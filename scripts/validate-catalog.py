#!/usr/bin/env python3
"""Validate integrity, non-duplication, licenses, contrast, and verification state of references/manifest.json."""
import hashlib, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REF = ROOT / "catalog"
LIMITS = json.loads((ROOT / "skills/formforge/runtime/strict-design-deny-rules.json").read_text())["thresholds"]

REQUIRED_V2_FIELDS = (
    "version", "motion_class", "motion_intensity", "event_trigger",
    "duration_ms", "easing", "interruption_safe", "reduced_motion_path",
    "fallback_path", "version_hash",
)
ALLOWED_MOTION_CLASSES = {"static", "state", "gesture", "scroll", "data", "ambient"}

def validate():
    errors = []
    mpath = REF / "manifest.json"
    if not mpath.is_file():
        return ["missing references/manifest.json — run scripts/build-index.py"]
    m = json.loads(mpath.read_text(encoding="utf-8"))
    if m.get("schema_version") != "2.0.0":
        errors.append("manifest schema_version != 2.0.0")

    seen_ids = set()
    by_fam_css = {}
    by_fam_html = {}
    fam_motion_counts = {}
    for bucket in ("accepted", "candidate", "rejected"):
        for item in m.get("components", {}).get(bucket, []):
            cid = item["id"]
            if cid in seen_ids:
                errors.append(f"duplicate id: {cid}")
            seen_ids.add(cid)
            cdir = ROOT / item["path"]
            meta_p = cdir / "metadata.json"
            if not meta_p.is_file():
                errors.append(f"{cid}: missing metadata.json")
                continue
            meta = json.loads(meta_p.read_text(encoding="utf-8"))
            for frel in item["adapted_files"] + [item["preview_path"], item["readme_path"]]:
                if not (ROOT / frel).is_file():
                    errors.append(f"{cid}: missing file {frel}")
            for vf in REQUIRED_V2_FIELDS:
                if vf not in meta:
                    errors.append(f"{cid}: missing V2 metadata field '{vf}'")
            mclass = meta.get("motion_class")
            if mclass not in ALLOWED_MOTION_CLASSES:
                errors.append(f"{cid}: invalid motion_class '{mclass}'")

            # Verify exact version_hash against adapted files
            h = hashlib.sha256()
            for fname in ("adapted/component.html", "adapted/component.css", "adapted/component.js"):
                fp = cdir / fname
                if fp.is_file():
                    h.update(fp.read_bytes())
            actual_hash = h.hexdigest()
            if meta.get("version_hash") != actual_hash:
                errors.append(f"{cid}: version_hash mismatch (expected {actual_hash}, got {meta.get('version_hash')})")

            raw_css = (cdir / "adapted/component.css").read_text(encoding="utf-8")
            stripped_css = re.sub(r"@media\s*\(prefers-reduced-motion:[^\n]+", "", raw_css)
            has_motion_css = bool(re.search(r"@keyframes|transform\s*:|clip-path\s*:|stroke-dashoffset|transition\s*:(?!\s*none)", stripped_css))
            if bucket == "accepted":
                fc = fam_motion_counts.setdefault(item["family"], {"static": 0, "animated": 0})
                if mclass == "static":
                    fc["static"] += 1
                else:
                    fc["animated"] += 1
                    if not has_motion_css:
                        errors.append(f"{cid}: motion_class='{mclass}' lacks real CSS motion outside reduced-motion rule")
            prov = meta.get("provenance", {})
            if not prov.get("license") or not prov.get("license_notice") or not prov.get("raw_source_sha256"):
                errors.append(f"{cid}: incomplete provenance/license")
            if prov.get("provenance_type") == "UPSTREAM_MIT_ADAPTED":
                if not (cdir / "source/upstream.source.txt").is_file() or not (REF / "licenses/uiverse-galaxy-MIT-LICENSE.txt").is_file():
                    errors.append(f"{cid}: missing verbatim upstream MIT archive files (upstream.source.txt or canonical MIT license)")
            elif prov.get("provenance_type") == "ORIGINAL_ADAPTATION":
                if not (cdir / "source/ORIGIN.md").is_file():
                    errors.append(f"{cid}: missing ORIGIN.md for ORIGINAL_ADAPTATION")
            else:
                errors.append(f"{cid}: invalid provenance_type {prov.get('provenance_type')}")

            # Detect normalized CSS or HTML duplicates within same family
            sc = f"ff-{item['family'][:3]}-{item['role']}"
            css_norm = (cdir / "adapted/component.css").read_text(encoding="utf-8").replace(sc, "CLS").strip()
            html_norm = (cdir / "adapted/component.html").read_text(encoding="utf-8").replace(sc, "CLS").strip()
            fam_css = by_fam_css.setdefault(item["family"], set())
            fam_html = by_fam_html.setdefault(item["family"], set())
            if css_norm in fam_css:
                errors.append(f"{cid}: duplicate normalized CSS within family {item['family']}")
            if html_norm in fam_html:
                errors.append(f"{cid}: duplicate normalized HTML within family {item['family']}")
            fam_css.add(css_norm)
            fam_html.add(html_norm)

            if bucket == "accepted":
                ver = meta.get("verification", {})
                if ver.get("status") != "PASS" or (meta.get("score") or 0) < LIMITS["min_catalog_score"]:
                    errors.append(f"{cid}: accepted entry lacks PASS >=85 verification")

    # Enforce per-family V2 motion composition (1-3 static, 7-9 animated)
    for fam, fc in sorted(fam_motion_counts.items()):
        if not (LIMITS["static_min"] <= fc["static"] <= LIMITS["static_max"] and LIMITS["animated_min"] <= fc["animated"] <= LIMITS["animated_max"]):
            errors.append(f"family {fam} static/animated split {fc} violates V2 rule (1-3 static, 7-9 animated)")

    # Orphan component directory check
    for cdir in sorted((REF / "components").glob("*/*")):
        if cdir.is_dir() and cdir.name not in seen_ids:
            errors.append(f"orphan component directory not indexed in manifest.json: {cdir.relative_to(ROOT)}")

    # Check palette contrast ratios
    for p_entry in m.get("visual", {}).get("palettes", []):
        p = json.loads((ROOT / p_entry["path"]).read_text(encoding="utf-8"))
        for pair, val in p.get("wcag_contrast_ratios", {}).items():
            if val < LIMITS["normal_contrast"]:
                errors.append(f"palette {p['id']} contrast {pair}={val} < 4.5")

    return errors

if __name__ == "__main__":
    errs = validate()
    if errs:
        print("\n".join(errs), file=sys.stderr)
        sys.exit(1)
    m = json.loads((REF / "manifest.json").read_text(encoding="utf-8"))
    print("Catalog validation passed:", json.dumps(m["counts"]))
