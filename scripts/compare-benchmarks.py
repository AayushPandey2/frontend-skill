#!/usr/bin/env python3
"""Compare design signatures across benchmark sites to detect unsupported layout/palette cloning."""
import argparse
import json
import re
import sys
from pathlib import Path


def extract_signature(site_dir: Path):
    html = (site_dir / "index.html").read_text(encoding="utf-8", errors="ignore")
    tokens_p = site_dir / "design-tokens.css"
    css_extra = tokens_p.read_text(encoding="utf-8", errors="ignore") if tokens_p.is_file() else ""
    blob = html + "\n" + css_extra

    du_p = site_dir / "design-use-manifest.json"
    du = json.loads(du_p.read_text(encoding="utf-8")) if du_p.is_file() else {}
    vs = du.get("visual_system", {})

    bg_match = re.search(r"--ff-bg\s*:\s*([^;]+);", blob)
    acc_match = re.search(r"--ff-accent\s*:\s*([^;]+);", blob)
    disp_match = re.search(r"--ff-disp\s*:\s*([^;]+);", blob)
    grid_match = re.search(r"grid-template-columns\s*:\s*([^;}{]+);", blob)
    bg_cls = re.findall(r"ff-bg-[a-z-]+", blob)
    comps = sorted(
        e.get("reference_id") for e in du.get("components_used", []) if e.get("reference_id")
    )

    return {
        "site": site_dir.name,
        "roadmap": du.get("roadmap", "unknown"),
        "palette": vs.get("palette") or (bg_match.group(1).strip() if bg_match else "none"),
        "accent": acc_match.group(1).strip() if acc_match else "none",
        "background": vs.get("background") or (bg_cls[0] if bg_cls else "none"),
        "typography": vs.get("typography") or (disp_match.group(1).strip() if disp_match else "none"),
        "fonts": du.get("fonts", {}),
        "layout": vs.get("layout") or (grid_match.group(1).strip() if grid_match else "none"),
        "components": comps,
    }


def similarity(a: dict, b: dict):
    core_keys = ("palette", "accent", "background", "typography", "layout")
    matches = sum(1 for k in core_keys if a.get(k) == b.get(k) and a.get(k) != "none")
    core_ratio = matches / len(core_keys)

    sa = set(a.get("components", []))
    sb = set(b.get("components", []))
    comp_jaccard = (len(sa & sb) / len(sa | sb)) if (sa or sb) else 0.0
    score = round(0.75 * core_ratio + 0.25 * comp_jaccard, 3)
    return score, core_ratio


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("dirs", nargs="+", type=Path, help="Site directories to compare")
    ap.add_argument("--fail-on-clone", action="store_true", help="Exit 1 if unrelated pair similarity >= 0.75")
    args = ap.parse_args()

    sigs = [extract_signature(d) for d in args.dirs]
    clones = []
    pairs = []
    for i in range(len(sigs)):
        for j in range(i + 1, len(sigs)):
            sim, core = similarity(sigs[i], sigs[j])
            rec = {"a": sigs[i]["site"], "b": sigs[j]["site"], "similarity": sim, "core_overlap": core}
            pairs.append(rec)
            if sim >= 0.75 or core >= 0.80:
                clones.append(rec)

    print(json.dumps({"signatures": sigs, "pairs": pairs, "clone_flags": clones}, indent=2))
    if args.fail_on_clone and clones:
        print(f"CLONE DETECTED: {clones}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
