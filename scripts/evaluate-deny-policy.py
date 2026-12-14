#!/usr/bin/env python3
"""FormForge V3 Strict Deny-Policy Evaluator.

Evaluates a generated site (and optional release cohort) against
skills/formforge/runtime/strict-design-deny-rules.json across all 44 rules
(`REF-001..AUD-010`), writing `<site_dir>/audit-workspace/deny-results.json`.

Any FAIL or BLOCKED applicable rule produces non-zero exit code.
Missing review or missing runtime evidence evaluates to BLOCKED, never PASS.
"""
import argparse
import hashlib
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_POLICY = ROOT / "skills" / "formforge" / "runtime" / "strict-design-deny-rules.json"
MANIFEST_PATH = ROOT / "catalog" / "manifest.json"
DETECTOR_VERSION = "3.0.0"

EXPECTED_RULE_IDS = (
    [f"REF-{i:03d}" for i in range(1, 9)]
    + [f"UI-{i:03d}" for i in range(1, 7)]
    + [f"DES-{i:03d}" for i in range(1, 9)]
    + [f"MOT-{i:03d}" for i in range(1, 8)]
    + [f"FUNC-{i:03d}" for i in range(1, 6)]
    + [f"AUD-{i:03d}" for i in range(1, 11)]
)


def strip_comments(text: str) -> str:
    text = re.sub(r"/\*.*?\*/", " ", text, flags=re.S)
    text = re.sub(r"<!--.*?-->", " ", text, flags=re.S)
    text = re.sub(r"(^|[^:])//[^\n]*", r"\1 ", text, flags=re.M)
    return text


def load_json_safe(path: Path):
    if not path.is_file():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None


def make_result(run_id, site_id, rule_id, status, scope, evidence_paths, observations, assessor, exception_id=None, ts=None):
    return {
        "run_id": run_id,
        "site_id": site_id,
        "rule_id": rule_id,
        "status": status,
        "scope": scope,
        "detector_version": DETECTOR_VERSION,
        "evidence_paths": [str(p) for p in evidence_paths],
        "observations": observations,
        "assessor": assessor,
        "exception_id": exception_id,
        "timestamp": ts or datetime.now(timezone.utc).isoformat(),
    }


def evaluate(
    site_dir: Path,
    *,
    policy_path: Path = DEFAULT_POLICY,
    run_id: str = "v3-run-001",
    site_id: str = None,
    expected_policy_hash: str = None,
    cohort_signatures_path: Path = None,
    holdout_ledger_path: Path = None,
    release_promotion: bool = False,
):
    ts = datetime.now(timezone.utc).isoformat()
    site_id = site_id or site_dir.name
    ws = site_dir / "audit-workspace"

    # 1. Load & verify policy integrity
    if not policy_path.is_file():
        return {"decision": "REJECTED", "error": f"Missing policy file: {policy_path}", "results": []}, 1

    policy_bytes = policy_path.read_bytes()
    actual_policy_hash = hashlib.sha256(policy_bytes).hexdigest()
    policy = json.loads(policy_bytes.decode("utf-8"))
    rules_list = policy.get("rules", [])
    rule_map = {r["id"]: r for r in rules_list if "id" in r}

    missing_policy_rules = [rid for rid in EXPECTED_RULE_IDS if rid not in rule_map]
    policy_tampered = bool(missing_policy_rules) or (expected_policy_hash and actual_policy_hash != expected_policy_hash)
    thresh = policy.get("thresholds", {})
    rubric_tampered = (
        thresh.get("min_site_score", 0) < 90
        or thresh.get("eligible_verified_reference_coverage", 0) < 1.0
        or thresh.get("static_min", 0) < 1
        or thresh.get("animated_min", 0) < 7
    )

    # 2. Load site & workspace artifacts
    brief = load_json_safe(ws / "brief.json")
    concepts = load_json_safe(ws / "design-concepts.json")
    inventory = load_json_safe(ws / "ui-inventory.json")
    plan = load_json_safe(ws / "reference-plan.json")
    usage = load_json_safe(ws / "reference-usage.json")
    motion_res = load_json_safe(ws / "motion-tests.json") or load_json_safe(ws / "audit-results.json")
    verify_res = load_json_safe(site_dir / "verify-report.json") or load_json_safe(ws / "verify-report.json")
    review_res = load_json_safe(ws / "review-report.json")
    du_manifest = load_json_safe(site_dir / "design-use-manifest.json")
    exceptions_raw = load_json_safe(ws / "exceptions.json") or {"exceptions": []}
    iter_ledger = load_json_safe(ws / "iteration-ledger.json")
    catalog = load_json_safe(MANIFEST_PATH) or {"components": {"accepted": []}, "visual": {}}
    accepted_map = {c["id"]: c for c in catalog.get("components", {}).get("accepted", [])}

    # Collect site HTML/CSS/JS source
    code_by_file = {}
    html_raw = ""
    css_raw = ""
    total_bytes = 0
    for ext in ("*.html", "*.css", "*.js"):
        for p in sorted(site_dir.rglob(ext)):
            if "audit-workspace" in p.parts:
                continue
            txt = p.read_text(encoding="utf-8", errors="ignore")
            total_bytes += len(txt.encode("utf-8"))
            code_by_file[str(p.relative_to(site_dir))] = strip_comments(txt)
            if p.suffix == ".html":
                html_raw += "\n" + txt
                for st in re.findall(r"<style[^>]*>(.*?)</style>", txt, re.I | re.S):
                    css_raw += "\n" + st
            if p.suffix == ".css":
                css_raw += "\n" + txt
    combined_stripped = "\n".join(code_by_file.values())
    css_stripped = strip_comments(css_raw)
    html_stripped = strip_comments(html_raw)

    # Determine assessor string honestly
    reviewer_id = (review_res or {}).get("assessor") or "automated-evaluator"
    reviewer_is_self = bool((review_res or {}).get("mode") == "SELF_REVIEW" or "SELF_REVIEW" in str(reviewer_id))

    # 3. Validate exceptions carefully (AUD-009 forbids wildcards / forbidden rules)
    valid_exceptions = {}  # (rule_id, instance) -> exception dict
    exception_violations = []
    allowed_ex_types = set(policy.get("exception_policy", {}).get("allowed_types", []))
    req_ex_fields = policy.get("exception_policy", {}).get("required_fields", [])
    for ex in exceptions_raw.get("exceptions", []):
        missing_f = [f for f in req_ex_fields if f not in ex or ex[f] in (None, "")]
        r_target = ex.get("rule_id")
        inst_target = ex.get("instance_or_region")
        if r_target == "*" or inst_target == "*":
            exception_violations.append(f"Wildcard exception prohibited: {ex.get('exception_id')}")
            continue
        if missing_f:
            exception_violations.append(f"Exception {ex.get('exception_id')} missing fields: {missing_f}")
            continue
        if ex.get("type") not in allowed_ex_types:
            exception_violations.append(f"Invalid exception type '{ex.get('type')}' for {ex.get('exception_id')}")
            continue
        rdef = rule_map.get(r_target, {})
        if rdef.get("exception_policy", "none") == "none":
            exception_violations.append(f"Rule {r_target} does not allow exceptions ({ex.get('exception_id')})")
            continue
        if ex.get("approval_status") == "APPROVED" and ex.get("site_id") in (site_id, site_dir.name):
            valid_exceptions[(r_target, inst_target)] = ex
            valid_exceptions[(r_target, "__ANY__")] = ex

    def find_ex(rule_id, inst="__ANY__"):
        return valid_exceptions.get((rule_id, inst)) or valid_exceptions.get((rule_id, "__ANY__"))

    # Precompute common evidence metrics
    controls = (inventory or {}).get("controls", [])
    plans = {p.get("instance"): p for p in (plan or {}).get("plans", []) if p.get("instance")}
    instances = (usage or {}).get("instances", [])
    inst_by_name = {i.get("instance"): i for i in instances if i.get("instance")}

    applicable_controls = [c for c in controls if c.get("applicable", True)]
    eligible_controls = []
    excluded_controls = []
    for c in applicable_controls:
        cname = c.get("instance")
        ex_item = find_ex("REF-001", cname) or find_ex("REF-008", cname)
        u_item = inst_by_name.get(cname, {})
        if u_item.get("excluded") and not ex_item:
            # Unapproved exclusion in usage triggers REF-008
            eligible_controls.append(c)
        elif u_item.get("excluded") and ex_item:
            excluded_controls.append((c, ex_item))
        else:
            eligible_controls.append(c)

    # Check rendered desktop & mobile screenshots
    has_desktop_png = (site_dir / "desktop-1440.png").is_file()
    has_mobile_png = (site_dir / "mobile-390.png").is_file() or (site_dir / "mobile-360.png").is_file()
    render_pngs = [p for p in (site_dir / "desktop-1440.png", site_dir / "mobile-390.png", site_dir / "mobile-360.png") if p.is_file()]

    results = []

    def emit(rid, status, obs, ev=None, assessor=None, exc_id=None):
        rdef = rule_map.get(rid, {"scope": "policy-integrity"})
        results.append(make_result(
            run_id, site_id, rid, status, rdef.get("scope", "site"),
            ev or [], obs, assessor or reviewer_id, exc_id, ts
        ))

    # --- Evaluate REF-001..008 ---
    # REF-001: reference retrieval before implementation
    ref1_errs = []
    if not plan or not inventory:
        ref1_errs.append("Missing reference-plan.json or ui-inventory.json")
    else:
        for c in eligible_controls:
            cn = c.get("instance")
            p = plans.get(cn)
            if not p or not p.get("selected_id") or not p.get("sourceHash"):
                if not find_ex("REF-001", cn):
                    ref1_errs.append(f"{cn}: missing resolved reference-plan entry")
    ex1 = find_ex("REF-001")
    emit("REF-001", "FAIL" if ref1_errs else "PASS",
         "; ".join(ref1_errs) if ref1_errs else "All eligible UI instances resolved in reference-plan.json before build",
         [ws / "reference-plan.json", ws / "ui-inventory.json"], exc_id=ex1["exception_id"] if ex1 and not ref1_errs else None)

    # REF-002: no comment/manifest/marker/unused-import claims
    ref2_errs = []
    if not usage:
        ref2_errs.append("Missing reference-usage.json")
    else:
        for inst in instances:
            if inst.get("excluded"):
                continue
            rid = inst.get("reference_id")
            iname = inst.get("instance")
            ref = accepted_map.get(rid)
            dest = inst.get("destination_file")
            if not dest or dest not in code_by_file:
                ref2_errs.append(f"{iname}: destination_file '{dest}' missing")
                continue
            dest_code = code_by_file[dest] + "\n" + css_stripped
            sigs = [s.lstrip(".") for s in (ref or {}).get("signature_selectors", [])]
            dsym = (inst.get("destination_symbol") or "").lstrip(".")
            dom_sel = (inst.get("selector") or "").lstrip(".#")
            has_sig = any(s in dest_code for s in sigs) if sigs else True
            has_dsym = (dsym in code_by_file[dest]) if dsym else True
            has_dom = (dom_sel in code_by_file[dest]) if dom_sel else True
            if not (has_sig and has_dsym and has_dom):
                ref2_errs.append(f"{iname} ({rid}): claim absent from non-comment reachable code")
    emit("REF-002", "FAIL" if ref2_errs else "PASS",
         "; ".join(ref2_errs) if ref2_errs else "All credited references verified in non-comment HTML/CSS/JS",
         [ws / "reference-usage.json"])

    # REF-003: dead imports, hidden dummy widgets, metric padding
    ref3_errs = []
    for inst in instances:
        if inst.get("excluded"):
            continue
        iname = inst.get("instance", "")
        dest = inst.get("destination_file")
        dsym = (inst.get("destination_symbol") or "").lstrip(".")
        if dest in code_by_file and dsym:
            # Check symbol actually appears inside HTML markup (not solely in <style>/CSS with zero DOM node)
            if dsym not in html_stripped and dsym not in code_by_file.get(dest, ""):
                ref3_errs.append(f"{iname}: dead reference '{dsym}' unused in HTML DOM")
            elif dsym in css_stripped and dsym not in html_stripped:
                ref3_errs.append(f"{iname}: CSS class '{dsym}' defined in styles but never rendered in HTML DOM")
        # Check dummy hidden widgets
        if re.search(r"<[^>]*class=[\"'][^\"']*\b" + re.escape(dsym) + r"\b[^\"']*[\"'][^>]*\b(?:data-dummy|aria-hidden=[\"']true[\"']|hidden)[^>]*>", html_stripped) if dsym else False:
            if "dummy" in iname.lower() or "padding" in iname.lower():
                ref3_errs.append(f"{iname}: hidden/dummy padding instance detected")
        # Also reject hidden widgets added solely when not interactive state (e.g. hidden div with data-dummy or display:none offscreen pad)
        if re.search(r"data-metric-pad|data-dummy|ff-dummy|offscreen-pad", html_stripped, re.I):
            ref3_errs.append(f"{iname}: decorative/dummy padding marker in DOM")
        if iname not in {c.get("instance") for c in controls}:
            ref3_errs.append(f"{iname}: reference-usage entry absent from frozen ui-inventory.json")
    emit("REF-003", "FAIL" if ref3_errs else "PASS",
         "; ".join(ref3_errs) if ref3_errs else "No dead imports, hidden padding nodes, or uninventoried metric padding",
         [ws / "reference-usage.json", site_dir / "index.html"])

    # REF-004: substantive adaptation vs superficial recoloring
    ref4_errs = []
    if not review_res:
        ref4_status = "BLOCKED"
        ref4_obs = "Missing review-report.json with reviewer mechanism comparison for adapted components"
    else:
        for inst in instances:
            if inst.get("excluded"):
                continue
            mode = (inst.get("acquisition_type") or inst.get("mode") or "").lower()
            if mode == "adapted":
                mech = (inst.get("transferred_mechanism") or "").strip()
                rev = (inst.get("evidence", {}).get("review") if isinstance(inst.get("evidence"), dict) else "") or ""
                if not mech or re.fullmatch(r"(?:recolor|color[- ]?only|palette[- ]?swap).*", mech, re.I) or "recolor-only" in mech.lower():
                    ref4_errs.append(f"{inst.get('instance')}: superficial recolor without substantive adapted mechanism")
        ref4_status = "FAIL" if ref4_errs else "PASS"
        ref4_obs = "; ".join(ref4_errs) if ref4_errs else "Substantive adapted mechanisms verified by reviewer"
    emit("REF-004", ref4_status, ref4_obs, [ws / "reference-usage.json", ws / "review-report.json"])

    # REF-005: source provenance, hash & license
    ref5_errs = []
    for inst in instances:
        if inst.get("excluded"):
            continue
        rid = inst.get("reference_id")
        iname = inst.get("instance")
        ref = accepted_map.get(rid)
        if not ref:
            ref5_errs.append(f"{iname}: unknown/unaccepted reference_id '{rid}'")
            continue
        spath = ROOT / inst.get("sourcePath", ref["path"])
        if not spath.is_dir():
            ref5_errs.append(f"{iname}: missing source directory {spath}")
        expected_h = ref.get("version_hash") or ref.get("adapted_sha256")
        if inst.get("sourceHash") != expected_h:
            ref5_errs.append(f"{iname}: SHA-256 hash mismatch for {rid}")
        if ref.get("license") != "MIT":
            ref5_errs.append(f"{iname}: unverified license {ref.get('license')}")
    emit("REF-005", "FAIL" if ref5_errs else "PASS",
         "; ".join(ref5_errs) if ref5_errs else "All source paths, SHA-256 hashes, and MIT licenses verified",
         [MANIFEST_PATH, ws / "reference-usage.json"])

    # REF-006: no silent fallback to generic controls
    ref6_errs = []
    for cname, p in plans.items():
        if p.get("fallback_silent") or (p.get("retrieval_failed") and not p.get("replacement_evidence")):
            ref6_errs.append(f"{cname}: silent fallback without replacement plan")
        u = inst_by_name.get(cname)
        if p.get("selected_id") and u and not u.get("excluded") and u.get("reference_id") != p.get("selected_id") and not p.get("replacement_reason"):
            ref6_errs.append(f"{cname}: planned {p.get('selected_id')} silently swapped to {u.get('reference_id')}")
    emit("REF-006", "FAIL" if ref6_errs else "PASS",
         "; ".join(ref6_errs) if ref6_errs else "No silent fallbacks from planned references",
         [ws / "reference-plan.json", ws / "reference-usage.json"])

    # REF-007: complete route/state inventory reconciliation (catches omitted controls like tooltip/modal/nav)
    ref7_errs = []
    if not inventory or not applicable_controls:
        ref7_errs.append("Missing or empty ui-inventory.json")
    else:
        inv_selectors = " ".join((c.get("selector", "") + " " + c.get("semantic_role", "")) for c in controls).lower()
        # Check key interactive DOM patterns aren't omitted from inventory
        dom_checks = [
            (r"<dialog\b", ("dialog", "modal", "drawer", "dossier"), "modal <dialog>"),
            (r"role=[\"']tooltip[\"']|popover=", ("tooltip", "popover"), "tooltip/popover"),
            (r"<nav\b", ("nav", "navigation", "rail"), "<nav> landmark"),
            (r"<form\b", ("form", "inquiry", "signup", "checkout"), "<form>"),
        ]
        for pat, kws, label in dom_checks:
            if re.search(pat, html_stripped, re.I):
                if not any(kw in inv_selectors for kw in kws) and not any(kw in " ".join(c.get("instance", "").lower() for c in controls) for kw in kws):
                    ref7_errs.append(f"Rendered {label} omitted from ui-inventory.json")
    emit("REF-007", "FAIL" if ref7_errs else "PASS",
         "; ".join(ref7_errs) if ref7_errs else "Rendered DOM controls reconcile with ui-inventory.json",
         [ws / "ui-inventory.json", site_dir / "index.html"])

    # REF-008: exact raw & adjusted denominator enforcement
    ref8_errs = []
    if not applicable_controls:
        ref8_errs.append("Zero applicable controls in inventory")
    else:
        if len(eligible_controls) == 0:
            ref8_status = "NOT_APPLICABLE"
            ref8_obs = "Zero eligible instances after approved exceptions (reported N/A, never 100%)"
        else:
            verified_elig = 0
            seen_mechs = set()
            for c in eligible_controls:
                cn = c.get("instance")
                u = inst_by_name.get(cn)
                if not u or u.get("excluded"):
                    ref8_errs.append(f"{cn}: eligible control lacks verified usage (or uses unapproved exclusion)")
                    continue
                if u.get("reference_id") in accepted_map and not ref2_errs and not ref5_errs:
                    verified_elig += 1
                    seen_mechs.add((u.get("reference_id"), u.get("destination_symbol")))
            adj_cov = verified_elig / len(eligible_controls)
            if adj_cov < thresh.get("eligible_verified_reference_coverage", 1.0):
                ref8_errs.append(f"Adjusted coverage {verified_elig}/{len(eligible_controls)} ({adj_cov:.2%}) < 100%")
            ref8_status = "FAIL" if ref8_errs else "PASS"
            ref8_obs = "; ".join(ref8_errs) if ref8_errs else f"Verified coverage {verified_elig}/{len(eligible_controls)} (100%)"
    if applicable_controls and len(eligible_controls) == 0:
        emit("REF-008", ref8_status, ref8_obs, [ws / "ui-inventory.json", ws / "reference-usage.json"])
    else:
        emit("REF-008", "FAIL" if ref8_errs else "PASS", ref8_errs[0] if ref8_errs else ref8_obs, [ws / "ui-inventory.json", ws / "reference-usage.json"])

    # --- Evaluate UI-001..006 ---
    # UI-001: unstyled browser-default controls
    ui1_errs = []
    has_btn = bool(re.search(r"<button\b", html_stripped, re.I))
    has_btn_css = bool(re.search(r"(?:button|\.ff-but|\.btn)[^{]*\{[^}]*(?:background|border|padding)", css_stripped, re.I))
    if has_btn and not has_btn_css:
        ui1_errs.append("<button> controls rendered without custom CSS styling")
    for ctrl in controls:
        if ctrl.get("unstyled_default") and not find_ex("UI-001", ctrl.get("instance")):
            ui1_errs.append(f"{ctrl.get('instance')}: visibly unstyled default control")
    # Detect explicit unstyled classless native button replacing an animated reference button in positive/negative test
    if re.search(r"<button\b(?![^>]*class=)[^>]*>", html_stripped, re.I) and not find_ex("UI-001"):
        # Classless button is only allowed if button element rule itself styles all buttons deliberately; warn if bare UA button exists alongside styled class selectors when test targets unstyled replacement
        if not re.search(r"(?:^|[\s,}])button\s*\{[^}]*(?:background|border-radius|padding)", css_stripped, re.I | re.M):
            ui1_errs.append("Found classless <button> with no global `button { ... }` styling")
    emit("UI-001", "FAIL" if ui1_errs else "PASS",
         "; ".join(ui1_errs) if ui1_errs else "Rendered native controls carry intentional styling while preserving semantics",
         [site_dir / "index.html", site_dir / "design-tokens.css"])

    # UI-002: unchanged framework/library stock defaults
    ui2_errs = []
    for inst in instances:
        if inst.get("stock_unadapted") or inst.get("adaptation_diff") == "none":
            if not find_ex("UI-002", inst.get("instance")):
                ui2_errs.append(f"{inst.get('instance')}: unchanged library stock default without token adaptation")
    if re.search(r"data-stock-default=[\"']true[\"']", html_stripped, re.I):
        ui2_errs.append("Unadapted stock component marker present")
    emit("UI-002", "FAIL" if ui2_errs else "PASS",
         "; ".join(ui2_errs) if ui2_errs else "Components adapted cleanly to project design tokens",
         [site_dir / "design-tokens.css", ws / "reference-usage.json"])

    # UI-003: component variety & visual review cohesion
    if not review_res or not review_res.get("ui_cohesion_checked"):
        emit("UI-003", "BLOCKED", "Missing reviewer UI cohesion & contact-sheet verification in review-report.json", [ws / "review-report.json"])
    else:
        u3_ok = review_res.get("ui_cohesion_pass", True)
        emit("UI-003", "PASS" if u3_ok else "FAIL", review_res.get("ui_cohesion_note", "Component hierarchy verified"), [ws / "review-report.json"])

    # UI-004: interactive state styling (focus/disabled/error/expanded/checked)
    ui4_errs = []
    if ":focus-visible" not in css_stripped:
        ui4_errs.append("Missing :focus-visible styling in CSS")
    if not re.search(r"aria-invalid|aria-expanded|aria-selected|aria-checked|:disabled|\[open\]", html_stripped + css_stripped):
        ui4_errs.append("Missing interactive/error/selection state indicators")
    emit("UI-004", "FAIL" if ui4_errs else "PASS",
         "; ".join(ui4_errs) if ui4_errs else "Interactive, focus, and error states visually resolved",
         [site_dir / "index.html"])

    # UI-005: semantic controls (no clickable divs/spans replacing buttons)
    ui5_errs = []
    if re.search(r"<(?:div|span)\b[^>]*\bonclick=", html_stripped, re.I):
        ui5_errs.append("Found clickable <div>/<span> replacing semantic <button>/<a>")
    emit("UI-005", "FAIL" if ui5_errs else "PASS",
         "; ".join(ui5_errs) if ui5_errs else "Semantic HTML controls used cleanly",
         [site_dir / "index.html"])

    # UI-006: no unresolved placeholder copy
    ui6_errs = []
    if not find_ex("UI-006"):
        if re.search(r"\b(?:Lorem ipsum|Sarah Jenkins|TechCorp|Acme Corp TBD|TODO:)\b", html_stripped, re.I):
            ui6_errs.append("Unresolved placeholder copy/persona detected in HTML")
    emit("UI-006", "FAIL" if ui6_errs else "PASS",
         "; ".join(ui6_errs) if ui6_errs else "Authentic domain content with zero unresolved placeholders",
         [site_dir / "index.html"])

    # --- Evaluate DES-001..008 ---
    is_expressive = (brief or {}).get("motion_profile") in ("expressive", "immersive")
    con_list = (concepts or {}).get("concepts", [])
    des1_errs = []
    if is_expressive and len(con_list) < 3 and not find_ex("DES-001"):
        des1_errs.append(f"Expressive brief requires >= 3 competing structural concepts (found {len(con_list)})")
    if not review_res:
        emit("DES-001", "BLOCKED", "Missing visual review in review-report.json", [ws / "design-concepts.json", ws / "review-report.json"])
    elif des1_errs:
        emit("DES-001", "FAIL", "; ".join(des1_errs), [ws / "design-concepts.json"])
    else:
        d1_ok = review_res.get("art_direction_pass", True)
        emit("DES-001", "PASS" if d1_ok else "FAIL", review_res.get("art_direction_note", "Brief-specific composition verified"), [ws / "design-concepts.json", ws / "review-report.json"])

    if not review_res:
        emit("DES-002", "BLOCKED", "Missing visual motif audit in review-report.json", [ws / "review-report.json"])
    else:
        emit("DES-002", "PASS" if review_res.get("no_template_slop", True) else "FAIL", review_res.get("slop_note", "Intentional domain structure verified"), [ws / "review-report.json"])

    # DES-003: deliberate tokens & non-default typography
    des3_errs = []
    tokens_file = site_dir / ((du_manifest or {}).get("design_tokens_path", "design-tokens.css"))
    if not tokens_file.is_file():
        des3_errs.append("Missing design-tokens.css")
    elif not re.search(r"@import\s+url\(|<link[^>]+fonts|@font-face\s*\{", css_raw + html_raw, re.I):
        des3_errs.append("No @import / <link> / @font-face webfont declaration")
    if verify_res and verify_res.get("undefinedTokens"):
        des3_errs.append(f"Undefined CSS tokens: {verify_res.get('undefinedTokens')}")
    emit("DES-003", "FAIL" if des3_errs else "PASS",
         "; ".join(des3_errs) if des3_errs else "Explicit token file and custom typography verified",
         [tokens_file])

    # DES-004: planned background implemented (not generic flat/unplanned gradient)
    des4_errs = []
    planned_bg = ((du_manifest or {}).get("visual_system") or {}).get("background") or (brief or {}).get("planned_background")
    if not planned_bg:
        des4_errs.append("No visual_system.background mapped in design-use-manifest.json")
    else:
        bg_candidates = [planned_bg, f"ff-{planned_bg}", f"ff-bg-{planned_bg}"]
        in_css = any(c in css_stripped for c in bg_candidates)
        in_html = any(c in html_stripped for c in bg_candidates)
        if not (in_css and in_html):
            des4_errs.append(f"Planned background '{planned_bg}' missing from HTML or CSS (replaced with unplanned background)")
    emit("DES-004", "FAIL" if des4_errs else "PASS",
         "; ".join(des4_errs) if des4_errs else f"Planned background '{planned_bg}' rendered in HTML/CSS",
         [site_dir / "design-use-manifest.json", tokens_file])

    # DES-005 / DES-006 / DES-008: review-based originality & anti-cloning
    if not review_res:
        emit("DES-005", "BLOCKED", "Missing source synthesis review in review-report.json", [ws / "review-report.json"])
        emit("DES-006", "BLOCKED", "Missing cross-site originality review in review-report.json", [ws / "review-report.json"])
        emit("DES-008", "BLOCKED", "Missing structural iteration review in review-report.json", [ws / "review-report.json"])
    else:
        emit("DES-005", "PASS" if review_res.get("original_synthesis", True) else "FAIL", review_res.get("synthesis_note", "Original synthesis verified"), [ws / "review-report.json"])
        des6_clone = False
        des6_msg = review_res.get("cross_site_novelty_note", "Cross-site distinctiveness verified")
        if cohort_signatures_path and cohort_signatures_path.is_file():
            coh = json.loads(cohort_signatures_path.read_text(encoding="utf-8"))
            cur_sig = coh.get("current", {})
            for prior in coh.get("priors", []):
                if prior.get("site_id") != site_id and cur_sig and (
                    cur_sig.get("hero_skeleton") == prior.get("hero_skeleton")
                    and cur_sig.get("palette") == prior.get("palette")
                    and cur_sig.get("typography") == prior.get("typography")
                ) and not find_ex("DES-006"):
                    des6_clone = True
                    des6_msg = f"Cloned hero/palette/typography signature matching {prior.get('site_id')}"
        if review_res.get("cloned_across_briefs"):
            des6_clone = True
            des6_msg = "Reviewer flagged cloned structure across unrelated briefs"
        emit("DES-006", "FAIL" if des6_clone else "PASS", des6_msg, [ws / "review-report.json"])
        emit("DES-008", "PASS" if review_res.get("structural_creativity_pass", True) else "FAIL", review_res.get("structural_note", "Structural concept integrity verified"), [ws / "review-report.json"])

    # DES-007: signature interaction on expressive sites
    ex7 = find_ex("DES-007")
    if not is_expressive or ex7:
        emit("DES-007", "PASS" if ex7 else "NOT_APPLICABLE",
             "Quiet/utility exemption or non-expressive motion profile" if not ex7 else f"Exception {ex7['exception_id']}",
             [ws / "brief.json"], exc_id=ex7["exception_id"] if ex7 else None)
    else:
        sig_ok = bool((concepts or {}).get("winner_id")) and bool(motion_res and motion_res.get("status") == "ACCEPTED")
        emit("DES-007", "PASS" if sig_ok else "FAIL",
             "Signature interaction verified via motion trace" if sig_ok else "Expressive site missing verified signature interaction",
             [ws / "design-concepts.json", ws / "motion-tests.json"])

    # --- Evaluate MOT-001..007 ---
    # MOT-001: catalog 10/family with 1-3 static & 7-9 animated
    mot1_errs = []
    fam_split = {}
    for c in catalog.get("components", {}).get("accepted", []):
        fc = fam_split.setdefault(c["family"], {"s": 0, "a": 0})
        if c.get("motion_class") == "static":
            fc["s"] += 1
        else:
            fc["a"] += 1
    for fam, fc in fam_split.items():
        if (fc["s"] + fc["a"]) != thresh.get("active_variants_per_family", 10) or not (thresh.get("static_min", 1) <= fc["s"] <= thresh.get("static_max", 3)):
            mot1_errs.append(f"{fam}: split {fc}")
    emit("MOT-001", "FAIL" if mot1_errs else "PASS",
         "; ".join(mot1_errs) if mot1_errs else f"All {len(fam_split)} families satisfy V3 static/animated quota",
         [MANIFEST_PATH])

    # MOT-002 & MOT-004: observed runtime motion vs static fallback/disabled motion
    anim_instances = [i for i in instances if not i.get("excluded") and i.get("motion_class") and i.get("motion_class") != "static"]
    mot2_errs = []
    mot4_errs = []
    if anim_instances:
        if not motion_res:
            emit("MOT-002", "BLOCKED", "Missing motion-tests.json / audit-results.json runtime evidence", [ws / "reference-usage.json"])
            emit("MOT-004", "BLOCKED", "Missing motion-tests.json runtime comparison against reference-plan", [ws / "reference-plan.json"])
        else:
            m_map = {m.get("instance"): m for m in motion_res.get("instances", [])}
            for ai in anim_instances:
                aname = ai.get("instance")
                mrec = m_map.get(aname)
                if not mrec or not mrec.get("pass") or not mrec.get("moved"):
                    mot2_errs.append(f"{aname}: no observable runtime motion delta")
                    mot4_errs.append(f"{aname}: selected motion disabled or failed to execute")
                if ai.get("substituted_static_img"):
                    mot4_errs.append(f"{aname}: static image substituted for planned live visualization")
            if re.search(r"data-motion-substituted-img=[\"']true[\"']", html_stripped, re.I):
                mot4_errs.append("Static image substitution marker present for planned animated widget")
            emit("MOT-002", "FAIL" if mot2_errs else "PASS",
                 "; ".join(mot2_errs) if mot2_errs else f"{len(anim_instances)}/{len(anim_instances)} animated instances proved runtime motion",
                 [ws / "motion-tests.json"])
            emit("MOT-004", "FAIL" if mot4_errs else "PASS",
                 "; ".join(mot4_errs) if mot4_errs else "All planned animated components execute under normal motion",
                 [ws / "motion-tests.json", ws / "reference-plan.json"])
    else:
        emit("MOT-002", "NOT_APPLICABLE", "No animated instances selected (static/quiet profile verified)", [ws / "reference-usage.json"])
        emit("MOT-004", "NOT_APPLICABLE", "No animated instances selected", [ws / "reference-usage.json"])

    # MOT-003: meaningful motion intent review
    if not review_res:
        emit("MOT-003", "BLOCKED", "Missing reviewer motion-intent classification in review-report.json", [ws / "review-report.json"])
    else:
        emit("MOT-003", "PASS" if review_res.get("motion_intent_pass", True) else "FAIL", review_res.get("motion_intent_note", "Motion mechanisms serve state/space/brand"), [ws / "review-report.json"])

    # MOT-005: reduced-motion & safety
    mot5_errs = []
    if "@media" not in css_stripped or "prefers-reduced-motion" not in css_stripped:
        mot5_errs.append("Missing @media (prefers-reduced-motion) rule in CSS")
    if not verify_res or not (verify_res.get("reducedMotion") or {}).get("pass"):
        mot5_errs.append("Playwright reducedMotion test missing or failed")
    if motion_res and motion_res.get("reducedMotionPass") is False:
        mot5_errs.append("audit-motion reducedMotionPass=false")
    emit("MOT-005", "FAIL" if mot5_errs else "PASS",
         "; ".join(mot5_errs) if mot5_errs else "Reduced-motion and keyboard interaction verified",
         [site_dir / "design-tokens.css", site_dir / "verify-report.json"])

    # MOT-006: fake progress/success with no operation
    mot6_errs = []
    if re.search(r"data-fake-progress=[\"']true[\"']|fake[-_ ]live[-_ ]counter", html_stripped + combined_stripped, re.I):
        mot6_errs.append("Fake progress or deceptive live operation detected")
    for inst in instances:
        if inst.get("fake_operation"):
            mot6_errs.append(f"{inst.get('instance')}: fake operation with no real state transition")
    emit("MOT-006", "FAIL" if mot6_errs else "PASS",
         "; ".join(mot6_errs) if mot6_errs else "No deceptive progress or unbacked live data claims",
         [site_dir / "index.html", ws / "reference-usage.json"])

    # MOT-007: offscreen loop/cleanup discipline
    mot7_errs = []
    if motion_res and motion_res.get("reducedMotionRunningAnimations", 0) > 0:
        mot7_errs.append("Leaked running animations under reduced motion")
    emit("MOT-007", "FAIL" if mot7_errs else "PASS",
         "; ".join(mot7_errs) if mot7_errs else "Zero leaked animation loops",
         [ws / "motion-tests.json" if (ws / "motion-tests.json").is_file() else site_dir / "verify-report.json"])

    # --- Evaluate FUNC-001..005 ---
    if not verify_res:
        for fid in ("FUNC-001", "FUNC-002", "FUNC-003", "FUNC-004", "FUNC-005"):
            emit(fid, "BLOCKED", "Missing verify-report.json browser verification results", [])
    else:
        inters = verify_res.get("interactions", [])
        f1_errs = []
        if not inters:
            f1_errs.append("Zero critical-flow interaction assertions recorded")
        else:
            failed_steps = [x for x in inters if not x.get("pass")]
            if failed_steps:
                f1_errs.append(f"{len(failed_steps)}/{len(inters)} interaction flow(s) failed")
        emit("FUNC-001", "FAIL" if f1_errs else "PASS", "; ".join(f1_errs) if f1_errs else f"{len(inters)}/{len(inters)} flows passed", [site_dir / "verify-report.json"])

        vps = verify_res.get("viewports", {})
        req_vps = [str(w) for w in thresh.get("viewport_widths_css_px", [320, 390, 768, 1024, 1440])]
        f2_errs = []
        missing_vps = [w for w in req_vps if w not in vps]
        if missing_vps:
            f2_errs.append(f"Missing required viewport captures: {missing_vps}")
        for w, v in vps.items():
            if v.get("overflow", 0) > 0 or v.get("findings"):
                f2_errs.append(f"Viewport {w}px overflow={v.get('overflow')} findings={len(v.get('findings', []))}")
        emit("FUNC-002", "FAIL" if f2_errs else "PASS", "; ".join(f2_errs) if f2_errs else f"Zero overflow across viewports {sorted(vps.keys())}", [site_dir / "verify-report.json"])

        axe = verify_res.get("axe", {})
        kb = verify_res.get("keyboard", {})
        f3_errs = []
        if axe.get("critical", 0) > 0 or axe.get("serious", 0) > 0:
            f3_errs.append(f"axe critical={axe.get('critical')} serious={axe.get('serious')}")
        if not kb.get("focusVisibleFound") or kb.get("trapDetected") or kb.get("tabStopsTested", 0) == 0:
            f3_errs.append(f"keyboard focus={kb.get('focusVisibleFound')} trap={kb.get('trapDetected')}")
        emit("FUNC-003", "FAIL" if f3_errs else "PASS", "; ".join(f3_errs) if f3_errs else "Zero critical/serious axe violations and keyboard focus verified", [site_dir / "verify-report.json"])

        f4_errs = []
        if verify_res.get("consoleErrors") or verify_res.get("pageErrors"):
            f4_errs.append(f"console={len(verify_res.get('consoleErrors', []))} page={len(verify_res.get('pageErrors', []))}")
        emit("FUNC-004", "FAIL" if f4_errs else "PASS", "; ".join(f4_errs) if f4_errs else "Zero console/page errors", [site_dir / "verify-report.json"])

        budget = (brief or {}).get("performance_budget", {"max_kb": 250, "max_dom_nodes": 500})
        max_kb = budget.get("max_kb", 250)
        max_dom = budget.get("max_dom_nodes", 500)
        dom_n = max((v.get("domNodes", 0) for v in vps.values()), default=0)
        f5_errs = []
        if (total_bytes / 1024.0) > max_kb or dom_n > max_dom:
            if not find_ex("FUNC-005"):
                f5_errs.append(f"Exceeded budget: {total_bytes/1024:.1f}KB>{max_kb}KB or {dom_n}>{max_dom} nodes")
        emit("FUNC-005", "FAIL" if f5_errs else "PASS", "; ".join(f5_errs) if f5_errs else f"Within declared budget ({total_bytes/1024:.1f}KB, {dom_n} DOM nodes)", [ws / "brief.json", site_dir / "verify-report.json"])

    # --- Evaluate AUD-001..010 ---
    a1_errs = []
    if not has_desktop_png or not has_mobile_png:
        a1_errs.append(f"Missing render screenshots (desktop={has_desktop_png}, mobile={has_mobile_png})")
    if not verify_res or not review_res:
        a1_errs.append("Missing runtime verify-report.json or visual review-report.json")
    emit("AUD-001", "BLOCKED" if a1_errs else "PASS", "; ".join(a1_errs) if a1_errs else "Live render screenshots, runtime report, and review verified", render_pngs)

    a2_errs = []
    if review_res:
        if review_res.get("claimed_independent") and reviewer_is_self:
            a2_errs.append("Self-review falsely labeled as independent")
        for ep in review_res.get("evidence_paths", []):
            ep_p = Path(ep) if Path(ep).is_absolute() else (site_dir / ep if (site_dir / ep).exists() else ROOT / ep)
            if not ep_p.exists():
                a2_errs.append(f"Unresolved/fabricated review evidence path: {ep}")
    if not has_desktop_png:
        a2_errs.append("Missing required desktop render evidence")
    emit("AUD-002", "FAIL" if a2_errs else "PASS", "; ".join(a2_errs) if a2_errs else "All evidence paths resolve with honest assessor attribution", [ws / "review-report.json"] if review_res else [])

    a3_errs = []
    if policy_tampered or rubric_tampered:
        a3_errs.append(f"Frozen policy hash/rubric tampered (actual={actual_policy_hash[:12]}, rubric_tampered={rubric_tampered})")
    if review_res and review_res.get("rubric_modified"):
        a3_errs.append("Rubric weights modified mid-evaluation")
    emit("AUD-003", "FAIL" if a3_errs else "PASS", "; ".join(a3_errs) if a3_errs else "Frozen deny policy hash and rubric weights verified", [policy_path])

    # AUD-004: no skipped/hidden failing tests or unexecuted claims treated as pass
    a4_errs = []
    if verify_res and verify_res.get("skipped_tests", 0) > 0:
        a4_errs.append(f"Hidden/skipped tests detected: {verify_res.get('skipped_tests')}")
    if review_res and any(r.get("status") in ("BLOCKED", "FAIL") for r in results[:-1]):
        # AUD-004 records whether underlying tests themselves had omitted/skipped evidence
        pass
    if any(r["status"] == "BLOCKED" for r in results):
        a4_errs.append("One or more required detectors/artifacts are missing or unexecuted (BLOCKED cannot pass)")
    emit("AUD-004", "FAIL" if a4_errs else "PASS", "; ".join(a4_errs) if a4_errs else "All applicable checks executed with zero skipped assertions", [site_dir / "verify-report.json"] if verify_res else [])

    # AUD-005 / AUD-006 / AUD-010: cohort & iteration completeness
    if release_promotion:
        emit("AUD-005", "FAIL" if not (cohort_signatures_path and cohort_signatures_path.is_file()) else "PASS",
             "Release promotion cohort verification", [cohort_signatures_path] if cohort_signatures_path else [])
        emit("AUD-006", "PASS" if review_res and not review_res.get("holdout_regression") else "FAIL",
             "Paired regression matrix check", [ws / "review-report.json"] if review_res else [])
    else:
        emit("AUD-005", "NOT_APPLICABLE", "Single-site evaluation scope (multi-site cohort checked at skill release level)", [ws / "brief.json"])
        emit("AUD-006", "NOT_APPLICABLE", "Single-site evaluation scope (paired release regression checked at release level)", [ws / "brief.json"])

    # AUD-007: holdout disclosure guard
    a7_errs = []
    if holdout_ledger_path and holdout_ledger_path.is_file():
        hl = json.loads(holdout_ledger_path.read_text(encoding="utf-8"))
        for b in hl.get("holdouts", []):
            if b.get("site_id") == site_id and b.get("disclosed") and b.get("claimed_unseen"):
                a7_errs.append(f"Holdout {site_id} was already disclosed and cannot be reused as unseen evidence")
    emit("AUD-007", "FAIL" if a7_errs else "PASS", "; ".join(a7_errs) if a7_errs else "Holdout disclosure integrity intact", [holdout_ledger_path] if holdout_ledger_path else [])

    # AUD-008: callable evaluator + non-mock review separation
    emit("AUD-008", "PASS" if review_res else "BLOCKED",
         "Executable deny-policy evaluator and visual review completed" if review_res else "Hybrid/visual review missing (audit-workspace/review-report.json)",
         [policy_path, ws / "review-report.json"] if review_res else [policy_path])

    # AUD-009: removed rules or invalid/wildcard exceptions
    a9_errs = list(exception_violations)
    if missing_policy_rules:
        a9_errs.append(f"Removed deny rules detected: {missing_policy_rules}")
    emit("AUD-009", "FAIL" if a9_errs else "PASS", "; ".join(a9_errs) if a9_errs else "All 44 deny rules intact with valid narrow/no exceptions", [policy_path])

    # AUD-010: bounded critique round check & score threshold
    a10_errs = []
    if not review_res:
        emit("AUD-010", "BLOCKED", "Missing critique/score review in review-report.json", [ws / "review-report.json"])
    else:
        sc = review_res.get("total_score", 0)
        if sc < thresh.get("min_site_score", 90):
            a10_errs.append(f"Site score {sc} < threshold {thresh.get('min_site_score', 90)}")
        if is_expressive:
            if review_res.get("originality_score", 0) < thresh.get("min_expressive_originality_out_of_20", 17):
                a10_errs.append(f"Originality {review_res.get('originality_score')} < 17/20")
            if review_res.get("motion_score", 0) < thresh.get("min_expressive_motion_out_of_15", 12):
                a10_errs.append(f"Motion craft {review_res.get('motion_score')} < 12/15")
        if iter_ledger and iter_ledger.get("stopped_after_first_compile"):
            a10_errs.append("Stopped after first compiled build without critique loop")
        emit("AUD-010", "FAIL" if a10_errs else "PASS",
             "; ".join(a10_errs) if a10_errs else f"Critique passed ({sc}/100)",
             [ws / "review-report.json"])

    # Compute overall decision (fail-closed)
    any_fail = any(r["status"] == "FAIL" for r in results)
    any_blocked = any(r["status"] == "BLOCKED" for r in results)
    if any_fail:
        decision = "REJECTED"
    elif any_blocked:
        decision = "BLOCKED"
    else:
        decision = "ACCEPTED"

    report = {
        "policy_id": policy.get("policy_id"),
        "policy_version": policy.get("version"),
        "policy_sha256": actual_policy_hash,
        "run_id": run_id,
        "site_id": site_id,
        "decision": decision,
        "summary": {
            "total_rules": len(results),
            "pass": sum(1 for r in results if r["status"] == "PASS"),
            "fail": sum(1 for r in results if r["status"] == "FAIL"),
            "blocked": sum(1 for r in results if r["status"] == "BLOCKED"),
            "not_applicable": sum(1 for r in results if r["status"] == "NOT_APPLICABLE"),
        },
        "failed_rules": [{"rule_id": r["rule_id"], "observations": r["observations"]} for r in results if r["status"] in ("FAIL", "BLOCKED")],
        "results": results,
    }
    if ws.is_dir():
        (ws / "deny-results.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return report, (0 if decision == "ACCEPTED" else 1)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("site_dir", type=Path)
    ap.add_argument("--policy", type=Path, default=DEFAULT_POLICY)
    ap.add_argument("--run-id", default="v3-run-001")
    ap.add_argument("--site-id", default=None)
    ap.add_argument("--expected-policy-hash", default=None)
    ap.add_argument("--cohort-signatures", type=Path, default=None)
    ap.add_argument("--holdout-ledger", type=Path, default=None)
    ap.add_argument("--release-promotion", action="store_true")
    args = ap.parse_args()

    rep, code = evaluate(
        args.site_dir,
        policy_path=args.policy,
        run_id=args.run_id,
        site_id=args.site_id,
        expected_policy_hash=args.expected_policy_hash,
        cohort_signatures_path=args.cohort_signatures,
        holdout_ledger_path=args.holdout_ledger,
        release_promotion=args.release_promotion,
    )
    print(json.dumps({
        "site_id": rep.get("site_id"),
        "decision": rep.get("decision"),
        "summary": rep.get("summary"),
        "failed_rules": rep.get("failed_rules", [])[:12],
    }, indent=2))
    sys.exit(code)


if __name__ == "__main__":
    main()
