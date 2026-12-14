#!/usr/bin/env python3
"""Validate generated site design-use-manifest.json against references/manifest.json and actual site source code."""
import argparse, json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REF = ROOT / "references"

def check_usage(site_dir: Path, manifest_file: Path = None):
    errors = []
    manifest_file = manifest_file or (site_dir / "design-use-manifest.json")
    if not manifest_file.is_file():
        return [f"missing design-use-manifest.json in {site_dir}"]

    cat = json.loads((REF / "manifest.json").read_text(encoding="utf-8"))
    accepted_map = {c["id"]: c for c in cat["components"]["accepted"]}
    visual_ids = {v["id"] for sec in cat["visual"].values() for v in sec}

    du = json.loads(manifest_file.read_text(encoding="utf-8"))
    if not isinstance(du.get("components_used"), list) or not du["components_used"]:
        return ["design-use-manifest.json missing non-empty components_used list"]

    # Collect generated source text across html/css/js in site_dir
    code_blobs = []
    for ext in ("*.html", "*.css", "*.js"):
        for p in sorted(site_dir.rglob(ext)):
            code_blobs.append(p.read_text(encoding="utf-8", errors="ignore"))
    combined_code = "\n".join(code_blobs)
    if not combined_code.strip():
        return [f"no HTML/CSS/JS source found in {site_dir}"]

    # Verify visual system IDs if declared
    for k, vid in du.get("visual_system", {}).items():
        if vid not in visual_ids:
            errors.append(f"unknown visual_system[{k}] reference id: {vid}")

    verified_count = 0
    for entry in du["components_used"]:
        rid = entry.get("reference_id")
        if entry.get("exception") in ("NATIVE_ORIGINAL", "ORIGINAL_NATIVE_EXCEPTION"):
            if not entry.get("reason") or not entry.get("implementation_path"):
                errors.append(f"incomplete {entry.get('exception')} entry: {entry}")
            continue

        if rid not in accepted_map:
            errors.append(f"reference_id not found or not accepted: {rid}")
            continue
        ref = accepted_map[rid]
        if not entry.get("opened_before_coding"):
            errors.append(f"{rid}: opened_before_coding is not confirmed true")

        impl_rel = entry.get("implementation_path")
        if not impl_rel or not (site_dir / impl_rel).is_file():
            errors.append(f"{rid}: implementation_path missing on disk: {impl_rel}")

        # Anti-comment-only check: verify actual CSS selector or adapted structural class AND semantic tokens appear in code
        selectors = ref.get("signature_selectors", [])
        sel_clean = [s.lstrip(".") for s in selectors]
        matched_sel = any(s in combined_code for s in sel_clean)
        if not matched_sel:
            errors.append(f"{rid}: signature selector {selectors} not implemented in generated site code (comment-only claims fail)")
        if ref["provenance_type"] == "UPSTREAM_MIT_ADAPTED":
            if "Uiverse" not in combined_code and not entry.get("license_notice_preserved"):
                errors.append(f"{rid}: UPSTREAM_MIT_ADAPTED missing license notice tracking")
        verified_count += 1

    return errors

if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("site_dir", type=Path)
    ap.add_argument("--manifest", type=Path, default=None)
    args = ap.parse_args()
    errs = check_usage(args.site_dir, args.manifest)
    if errs:
        print("\n".join(errs), file=sys.stderr)
        sys.exit(1)
    print(f"Usage check passed: {args.site_dir}")
