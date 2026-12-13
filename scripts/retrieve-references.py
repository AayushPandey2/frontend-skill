#!/usr/bin/env python3
"""Deterministic metadata scoring and retrieval of local approved references (top N per family + visual system)."""
import argparse, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REF = ROOT / "references"

def score_candidate(item, tokens, theme, density):
    text_blob = " ".join([
        item["id"], item["title"], item["role"], item["semantic_role"],
        " ".join(item.get("tags", {}).get("purpose", []))
    ]).lower()
    score = 0.0
    for tok in tokens:
        if tok in text_blob:
            score += 4.0
        if tok in item["role"].lower():
            score += 3.0
    if theme and theme in item.get("tags", {}).get("theme", []):
        score += 1.5
    if density and density == item.get("tags", {}).get("density"):
        score += 1.0
    score += (item.get("score") or 85) * 0.02
    if item.get("provenance_type") == "UPSTREAM_MIT_ADAPTED":
        score += 0.5
    return round(score, 3)

def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--brief", required=True)
    ap.add_argument("--families", default="")
    ap.add_argument("--direction", default="editorial")
    ap.add_argument("--theme", default="light")
    ap.add_argument("--density", default="balanced")
    ap.add_argument("--top", type=int, default=3)
    args = ap.parse_args()

    manifest = json.loads((REF / "manifest.json").read_text(encoding="utf-8"))
    tokens = [w for w in re.findall(r"[a-z0-9-]+", args.brief.lower()) if len(w) > 2]

    # Resolve design direction & linked visual system
    dir_file = REF / "design-directions" / f"{args.direction}.json"
    if not dir_file.is_file():
        dir_file = REF / "design-directions" / "minimal.json"
    direction = json.loads(dir_file.read_text(encoding="utf-8"))

    pal_slug = direction["recommended_palette"].replace("pal-", "")
    if args.theme == "dark" and pal_slug not in ("dark-graphite", "deep-violet"):
        pal_slug = "dark-graphite"

    visual_bundle = {
        "direction": direction,
        "palette": json.loads((REF / "palettes" / f"{pal_slug}.json").read_text(encoding="utf-8")),
        "typography": json.loads((REF / "typography" / f"{direction['recommended_typography'].replace('type-', '')}.json").read_text(encoding="utf-8")),
        "background": json.loads((REF / "backgrounds" / f"{direction['recommended_background'].replace('bg-', '')}.json").read_text(encoding="utf-8")),
        "layout": json.loads((REF / "layouts" / f"{direction['recommended_layout'].replace('lay-', '')}.json").read_text(encoding="utf-8")),
    }

    req_fams = [f.strip() for f in args.families.split(",") if f.strip()]
    pool = manifest["components"]["accepted"]
    if not req_fams:
        req_fams = sorted({c["family"] for c in pool})

    retrieved = {}
    for fam in req_fams:
        cands = [c for c in pool if c["family"] == fam]
        ranked = sorted(cands, key=lambda c: (-score_candidate(c, tokens, args.theme, args.density), c["id"]))
        retrieved[fam] = [
            {
                "id": c["id"],
                "title": c["title"],
                "role": c["role"],
                "provenance_type": c["provenance_type"],
                "license": c["license"],
                "score_retrieval": score_candidate(c, tokens, args.theme, args.density),
                "component_score": c["score"],
                "open_before_coding": c["adapted_files"] + [c["readme_path"]],
                "signature_selectors": c["signature_selectors"]
            }
            for c in ranked[:args.top]
        ]

    print(json.dumps({
        "brief": args.brief,
        "visual_system": visual_bundle,
        "candidates_by_family": retrieved
    }, indent=2))

if __name__ == "__main__":
    main()
