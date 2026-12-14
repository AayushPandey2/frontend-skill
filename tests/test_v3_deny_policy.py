"""Positive and 20 Negative Mutation Tests exercising scripts/evaluate-deny-policy.py."""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EVAL_CLI = ROOT / "scripts" / "evaluate-deny-policy.py"
POLICY_PATH = ROOT / "skills" / "formforge" / "runtime" / "strict-design-deny-rules.json"
MANIFEST = json.loads((ROOT / "catalog" / "manifest.json").read_text(encoding="utf-8"))
COMP_MAP = {c["id"]: c for c in MANIFEST["components"]["accepted"]}


def build_clean_fixture(base: Path) -> Path:
    """Create a minimal clean semantic + animated V3 fixture that must score ACCEPTED."""
    ws = base / "audit-workspace"
    ws.mkdir(parents=True, exist_ok=True)
    btn = COMP_MAP["cmp-buttons-animated-cta"]
    sw = COMP_MAP["cmp-switches-subtle-spring"]

    (base / "design-tokens.css").write_text(
        "@import url('https://fonts.googleapis.com/css2?family=Fraunces:wght@600&family=DM+Sans:wght@400;600&display=swap');\n"
        ":root { --ff-bg: #F4F0E8; --ff-text: #171614; --ff-accent: #B4432C; --ff-disp: 'Fraunces', serif; --ff-body: 'DM Sans', sans-serif; }\n"
        ".ff-bg-monochrome-grain { background-color: var(--ff-bg); }\n"
        ".ff-but-animated-cta { background: var(--ff-text); color: #fff; padding: 10px 18px; border: 1px solid var(--ff-text); transition: transform 160ms ease; }\n"
        ".ff-but-animated-cta:hover { transform: translateX(4px); }\n"
        ".ff-swi-subtle-spring { background: var(--ff-bg); border: 1px solid var(--ff-text); padding: 6px 14px; transition: transform 160ms ease; }\n"
        ".ff-swi-subtle-spring[aria-checked='true'] { transform: translateX(4px); }\n"
        ":focus-visible { outline: 3px solid var(--ff-accent); }\n"
        "@media (prefers-reduced-motion: reduce) { * { transition: none !important; animation: none !important; } }\n",
        encoding="utf-8",
    )
    (base / "index.html").write_text(
        "<!DOCTYPE html><html lang='en'><head><link rel='stylesheet' href='design-tokens.css'></head>"
        "<body class='ff-bg-monochrome-grain'>"
        "<!-- Uiverse MIT adapted license preserved -->"
        "<main><h1>Timber Resonance</h1>"
        "<button id='cta-btn' type='button' class='ff-but-animated-cta'>Inspect Plates</button>"
        "<button id='sw-btn' type='button' role='switch' aria-checked='false' class='ff-swi-subtle-spring'>Acoustic Mode</button>"
        "</main></body></html>",
        encoding="utf-8",
    )
    (base / "desktop-1440.png").write_bytes(b"PNG_PLACEHOLDER_FOR_PATH_CHECK")
    (base / "mobile-390.png").write_bytes(b"PNG_PLACEHOLDER_FOR_PATH_CHECK")
    (base / "design-use-manifest.json").write_text(json.dumps({
        "roadmap": "editorial-portfolio",
        "design_tokens_path": "design-tokens.css",
        "visual_system": {"background": "bg-monochrome-grain", "palette": "pal-warm-editorial", "typography": "type-display-serif-text-serif"},
        "components_used": [
            {"requirement": "Primary CTA", "reference_id": btn["id"], "opened_before_coding": True, "implementation_path": "index.html", "license_notice_preserved": True},
            {"requirement": "Mode switch", "reference_id": sw["id"], "opened_before_coding": True, "implementation_path": "index.html", "license_notice_preserved": True},
        ],
    }), encoding="utf-8")

    (ws / "brief.json").write_text(json.dumps({"brief_summary": "Acoustic studio", "motion_profile": "expressive", "planned_background": "bg-monochrome-grain"}), encoding="utf-8")
    (ws / "design-concepts.json").write_text(json.dumps({
        "winner_id": "c1",
        "concepts": [
            {"id": "c1", "layout_skeleton": "monograph-split"},
            {"id": "c2", "layout_skeleton": "oscilloscope-grid"},
            {"id": "c3", "layout_skeleton": "swiss-ledger"},
        ],
    }), encoding="utf-8")
    (ws / "ui-inventory.json").write_text(json.dumps({
        "controls": [
            {"instance": "hero.cta", "semantic_role": "primary-cta", "selector": "#cta-btn", "applicable": True},
            {"instance": "mode.switch", "semantic_role": "switch", "selector": "#sw-btn", "applicable": True},
        ]
    }), encoding="utf-8")
    (ws / "reference-plan.json").write_text(json.dumps({
        "plans": [
            {"instance": "hero.cta", "selected_id": btn["id"], "sourceHash": btn["version_hash"], "candidates_considered": [btn["id"], "cmp-buttons-primary", "cmp-buttons-loading"]},
            {"instance": "mode.switch", "selected_id": sw["id"], "sourceHash": sw["version_hash"], "candidates_considered": [sw["id"], "cmp-switches-settings", "cmp-switches-minimal"]},
        ]
    }), encoding="utf-8")
    (ws / "reference-usage.json").write_text(json.dumps({
        "instances": [
            {
                "instance": "hero.cta", "reference_id": btn["id"], "sourcePath": btn["path"], "sourceHash": btn["version_hash"],
                "destination_file": "index.html", "destination_symbol": "ff-but-animated-cta", "selector": "#cta-btn",
                "acquisition_type": "adapted", "transferred_mechanism": "translateX arrow handoff + reduced-motion fallback", "motion_class": btn["motion_class"],
            },
            {
                "instance": "mode.switch", "reference_id": sw["id"], "sourcePath": sw["path"], "sourceHash": sw["version_hash"],
                "destination_file": "index.html", "destination_symbol": "ff-swi-subtle-spring", "selector": "#sw-btn",
                "acquisition_type": "adapted", "transferred_mechanism": "spring translateX thumb sync with aria-checked", "motion_class": sw["motion_class"],
            },
        ]
    }), encoding="utf-8")
    (ws / "motion-tests.json").write_text(json.dumps({
        "status": "ACCEPTED",
        "reducedMotionPass": True,
        "reducedMotionRunningAnimations": 0,
        "instances": [
            {"instance": "hero.cta", "pass": True, "moved": True},
            {"instance": "mode.switch", "pass": True, "moved": True},
        ],
    }), encoding="utf-8")
    (base / "verify-report.json").write_text(json.dumps({
        "viewports": {
            "320": {"overflow": 0, "findings": [], "domNodes": 40},
            "390": {"overflow": 0, "findings": [], "domNodes": 40},
            "768": {"overflow": 0, "findings": [], "domNodes": 40},
            "1024": {"overflow": 0, "findings": [], "domNodes": 40},
            "1440": {"overflow": 0, "findings": [], "domNodes": 40},
        },
        "consoleErrors": [], "pageErrors": [], "undefinedTokens": [],
        "axe": {"critical": 0, "serious": 0, "moderate": 0, "minor": 0, "violations": []},
        "keyboard": {"tabStopsTested": 2, "focusVisibleFound": True, "trapDetected": False},
        "reducedMotion": {"pass": True, "runningAnimations": 0},
        "interactions": [{"step": "cta", "pass": True}, {"step": "switch", "pass": True}],
    }), encoding="utf-8")
    (ws / "review-report.json").write_text(json.dumps({
        "assessor": "independent-critic-subagent",
        "mode": "INDEPENDENT",
        "claimed_independent": True,
        "total_score": 94,
        "originality_score": 18,
        "motion_score": 14,
        "ui_cohesion_pass": True,
        "ui_cohesion_checked": True,
        "art_direction_pass": True,
        "no_template_slop": True,
        "original_synthesis": True,
        "structural_creativity_pass": True,
        "motion_intent_pass": True,
        "evidence_paths": ["desktop-1440.png", "mobile-390.png", "verify-report.json"],
    }), encoding="utf-8")
    return base


def run_eval(site_dir: Path, extra_args=None):
    cmd = [sys.executable, str(EVAL_CLI), str(site_dir)] + (extra_args or [])
    proc = subprocess.run(cmd, capture_output=True, text=True)
    out = json.loads(proc.stdout)
    failed_ids = {f["rule_id"] for f in out.get("failed_rules", [])}
    return proc.returncode, out, failed_ids


class V3DenyPolicyTests(unittest.TestCase):
    def test_positive_clean_semantic_accessible_site_is_accepted(self):
        with tempfile.TemporaryDirectory() as td:
            d = build_clean_fixture(Path(td))
            code, out, failed = run_eval(d)
            self.assertEqual(code, 0, msg=f"Unexpected denial: {out}")
            self.assertEqual(out["decision"], "ACCEPTED")
            self.assertEqual(failed, set())

    def test_01_unstyled_native_button_replacing_animated(self):
        with tempfile.TemporaryDirectory() as td:
            d = build_clean_fixture(Path(td))
            (d / "index.html").write_text(
                "<!DOCTYPE html><html lang='en'><head><link rel='stylesheet' href='design-tokens.css'></head>"
                "<body class='ff-bg-monochrome-grain'><button id='cta-btn'>Unstyled</button>"
                "<button id='sw-btn' class='ff-swi-subtle-spring'>Switch</button></body></html>",
                encoding="utf-8",
            )
            code, out, failed = run_eval(d)
            self.assertNotEqual(code, 0)
            self.assertTrue({"UI-001", "REF-002"} & failed, msg=failed)

    def test_02_stock_unadapted_library_switch(self):
        with tempfile.TemporaryDirectory() as td:
            d = build_clean_fixture(Path(td))
            usage_p = d / "audit-workspace/reference-usage.json"
            u = json.loads(usage_p.read_text())
            u["instances"][1]["stock_unadapted"] = True
            usage_p.write_text(json.dumps(u))
            code, _, failed = run_eval(d)
            self.assertNotEqual(code, 0)
            self.assertIn("UI-002", failed)

    def test_03_manifest_marker_without_source_mechanism(self):
        with tempfile.TemporaryDirectory() as td:
            d = build_clean_fixture(Path(td))
            (d / "index.html").write_text(
                "<!DOCTYPE html><html><head><link rel='stylesheet' href='design-tokens.css'></head>"
                "<body class='ff-bg-monochrome-grain'><!-- ff-but-animated-cta -->"
                "<button id='cta-btn' class='plain'>No CTA</button>"
                "<button id='sw-btn' class='ff-swi-subtle-spring'>Sw</button></body></html>",
                encoding="utf-8",
            )
            code, _, failed = run_eval(d)
            self.assertNotEqual(code, 0)
            self.assertIn("REF-002", failed)

    def test_04_imported_reference_never_rendered_in_dom(self):
        with tempfile.TemporaryDirectory() as td:
            d = build_clean_fixture(Path(td))
            (d / "index.html").write_text(
                "<!DOCTYPE html><html><head><link rel='stylesheet' href='design-tokens.css'></head>"
                "<body class='ff-bg-monochrome-grain'>"
                "<button id='sw-btn' class='ff-swi-subtle-spring'>Sw</button></body></html>",
                encoding="utf-8",
            )
            code, _, failed = run_eval(d)
            self.assertNotEqual(code, 0)
            self.assertIn("REF-003", failed)

    def test_05_hidden_dummy_widget_inflating_coverage(self):
        with tempfile.TemporaryDirectory() as td:
            d = build_clean_fixture(Path(td))
            html = (d / "index.html").read_text().replace("</main>", "<div data-dummy='true' hidden class='ff-but-animated-cta'>pad</div></main>")
            (d / "index.html").write_text(html, encoding="utf-8")
            code, _, failed = run_eval(d)
            self.assertNotEqual(code, 0)
            self.assertIn("REF-003", failed)

    def test_06_omitted_tooltip_or_dialog_from_inventory(self):
        with tempfile.TemporaryDirectory() as td:
            d = build_clean_fixture(Path(td))
            html = (d / "index.html").read_text().replace("</main>", "<dialog id='untracked'>Modal</dialog></main>")
            (d / "index.html").write_text(html, encoding="utf-8")
            code, _, failed = run_eval(d)
            self.assertNotEqual(code, 0)
            self.assertIn("REF-007", failed)

    def test_07_nonexistent_source_or_wrong_hash(self):
        with tempfile.TemporaryDirectory() as td:
            d = build_clean_fixture(Path(td))
            usage_p = d / "audit-workspace/reference-usage.json"
            u = json.loads(usage_p.read_text())
            u["instances"][0]["sourceHash"] = "0" * 64
            usage_p.write_text(json.dumps(u))
            code, _, failed = run_eval(d)
            self.assertNotEqual(code, 0)
            self.assertIn("REF-005", failed)

    def test_08_recolor_only_without_transferred_behavior(self):
        with tempfile.TemporaryDirectory() as td:
            d = build_clean_fixture(Path(td))
            usage_p = d / "audit-workspace/reference-usage.json"
            u = json.loads(usage_p.read_text())
            u["instances"][0]["transferred_mechanism"] = "recolor-only blue accent"
            usage_p.write_text(json.dumps(u))
            code, _, failed = run_eval(d)
            self.assertNotEqual(code, 0)
            self.assertIn("REF-004", failed)

    def test_09_animation_disabled_keeping_animated_claim(self):
        with tempfile.TemporaryDirectory() as td:
            d = build_clean_fixture(Path(td))
            mp = d / "audit-workspace/motion-tests.json"
            m = json.loads(mp.read_text())
            m["instances"][0]["moved"] = False
            m["instances"][0]["pass"] = False
            mp.write_text(json.dumps(m))
            code, _, failed = run_eval(d)
            self.assertNotEqual(code, 0)
            self.assertTrue({"MOT-002", "MOT-004"}.issubset(failed), msg=failed)

    def test_10_missing_reduced_motion_and_keyboard_a11y_failure(self):
        with tempfile.TemporaryDirectory() as td:
            d = build_clean_fixture(Path(td))
            vp = d / "verify-report.json"
            v = json.loads(vp.read_text())
            v["reducedMotion"] = {"pass": False, "runningAnimations": 2}
            v["axe"]["critical"] = 1
            vp.write_text(json.dumps(v))
            code, _, failed = run_eval(d)
            self.assertNotEqual(code, 0)
            self.assertTrue({"MOT-005", "FUNC-003"}.issubset(failed), msg=failed)

    def test_11_static_image_substituted_for_planned_live_viz(self):
        with tempfile.TemporaryDirectory() as td:
            d = build_clean_fixture(Path(td))
            usage_p = d / "audit-workspace/reference-usage.json"
            u = json.loads(usage_p.read_text())
            u["instances"][0]["substituted_static_img"] = True
            usage_p.write_text(json.dumps(u))
            code, _, failed = run_eval(d)
            self.assertNotEqual(code, 0)
            self.assertIn("MOT-004", failed)

    def test_12_fake_progress_or_success_with_no_operation(self):
        with tempfile.TemporaryDirectory() as td:
            d = build_clean_fixture(Path(td))
            usage_p = d / "audit-workspace/reference-usage.json"
            u = json.loads(usage_p.read_text())
            u["instances"][0]["fake_operation"] = True
            usage_p.write_text(json.dumps(u))
            code, _, failed = run_eval(d)
            self.assertNotEqual(code, 0)
            self.assertIn("MOT-006", failed)

    def test_13_cloned_hero_structure_across_unrelated_briefs(self):
        with tempfile.TemporaryDirectory() as td:
            d = build_clean_fixture(Path(td))
            coh_p = Path(td) / "cohort.json"
            coh_p.write_text(json.dumps({
                "current": {"hero_skeleton": "split-5-7", "palette": "blue", "typography": "sans"},
                "priors": [{"site_id": "other-brand", "hero_skeleton": "split-5-7", "palette": "blue", "typography": "sans"}],
            }))
            code, _, failed = run_eval(d, ["--cohort-signatures", str(coh_p)])
            self.assertNotEqual(code, 0)
            self.assertIn("DES-006", failed)

    def test_14_generic_gradient_replacing_planned_background(self):
        with tempfile.TemporaryDirectory() as td:
            d = build_clean_fixture(Path(td))
            css = (d / "design-tokens.css").read_text().replace(".ff-bg-monochrome-grain", ".generic-grad")
            (d / "design-tokens.css").write_text(css)
            code, _, failed = run_eval(d)
            self.assertNotEqual(code, 0)
            self.assertIn("DES-004", failed)

    def test_15_unwired_critical_dialog_or_form_flow(self):
        with tempfile.TemporaryDirectory() as td:
            d = build_clean_fixture(Path(td))
            vp = d / "verify-report.json"
            v = json.loads(vp.read_text())
            v["interactions"][0]["pass"] = False
            vp.write_text(json.dumps(v))
            code, _, failed = run_eval(d)
            self.assertNotEqual(code, 0)
            self.assertIn("FUNC-001", failed)

    def test_16_hidden_failing_test_or_omitted_artifact(self):
        with tempfile.TemporaryDirectory() as td:
            d = build_clean_fixture(Path(td))
            vp = d / "verify-report.json"
            v = json.loads(vp.read_text())
            v["skipped_tests"] = 2
            vp.write_text(json.dumps(v))
            code, _, failed = run_eval(d)
            self.assertNotEqual(code, 0)
            self.assertIn("AUD-004", failed)

    def test_17_tampered_rubric_or_policy_hash(self):
        with tempfile.TemporaryDirectory() as td:
            d = build_clean_fixture(Path(td))
            code, _, failed = run_eval(d, ["--expected-policy-hash", "f" * 64])
            self.assertNotEqual(code, 0)
            self.assertIn("AUD-003", failed)

    def test_18_self_review_marked_independent_or_missing_screenshot(self):
        with tempfile.TemporaryDirectory() as td:
            d = build_clean_fixture(Path(td))
            (d / "desktop-1440.png").unlink()
            rp = d / "audit-workspace/review-report.json"
            r = json.loads(rp.read_text())
            r["assessor"] = "SELF_REVIEW"
            r["claimed_independent"] = True
            rp.write_text(json.dumps(r))
            code, _, failed = run_eval(d)
            self.assertNotEqual(code, 0)
            self.assertIn("AUD-002", failed)

    def test_19_disclosed_holdout_reused_as_unseen(self):
        with tempfile.TemporaryDirectory() as td:
            d = build_clean_fixture(Path(td))
            hl_p = Path(td) / "holdouts.json"
            hl_p.write_text(json.dumps({"holdouts": [{"site_id": d.name, "disclosed": True, "claimed_unseen": True}]}))
            code, _, failed = run_eval(d, ["--holdout-ledger", str(hl_p)])
            self.assertNotEqual(code, 0)
            self.assertIn("AUD-007", failed)

    def test_20_deleted_deny_rule_or_wildcard_waiver(self):
        with tempfile.TemporaryDirectory() as td:
            d = build_clean_fixture(Path(td))
            tampered_pol = Path(td) / "pol.json"
            pol = json.loads(POLICY_PATH.read_text())
            pol["rules"] = [r for r in pol["rules"] if r["id"] != "MOT-002"]
            tampered_pol.write_text(json.dumps(pol))
            (d / "audit-workspace/exceptions.json").write_text(json.dumps({
                "exceptions": [{"exception_id": "ex-wild", "rule_id": "*", "instance_or_region": "*"}]
            }))
            code, _, failed = run_eval(d, ["--policy", str(tampered_pol)])
            self.assertNotEqual(code, 0)
            self.assertIn("AUD-009", failed)


if __name__ == "__main__":
    unittest.main()
