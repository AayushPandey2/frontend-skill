#!/usr/bin/env python3
"""Deterministic metadata scoring and retrieval of local approved references (top N per family + visual system)."""
import argparse, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REF = ROOT / "references"

SYNONYMS = {
    "demo": ["contact", "sign-up"],
    "trial": ["sign-up", "contact"],
    "inquiry": ["contact"],
    "commission": ["contact"],
    "request": ["contact"],
    "billing": ["pricing", "checkout", "segmented"],
    "pricing": ["pricing", "segmented"],
    "plan": ["pricing", "pricing-option"],
    "filter": ["search", "pill-selection", "filter"],
    "bag": ["side-drawer", "quantity", "product"],
    "cart": ["side-drawer", "quantity", "product"],
    "docs": ["nav-link", "copy-feedback", "compact"],
    "sdk": ["boxed", "copy-feedback"],
    "snippet": ["copy-feedback"],
    "incident": ["dense-table", "alert-dialog", "empty-state"],
    "severity": ["boxed", "status"],
    "onboard": ["card", "settings", "file-picker"],
}

def score_candidate(item, tokens, theme, density):
    expanded = set(tokens)
    for tok in tokens:
        expanded.update(SYNONYMS.get(tok, []))
    role_blob = f"{item['id']} {item['role']}".lower()
    text_blob = f"{role_blob} {item['title']} {item['semantic_role']} {' '.join(item.get('tags', {}).get('purpose', []))}".lower()
    score = 0.0
    for tok in expanded:
        if tok in item["role"].lower():
            score += 8.0
        elif tok in text_blob:
            score += 3.5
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
    ap.add_argument("--direction", default="auto")
    ap.add_argument("--theme", default="light")
    ap.add_argument("--density", default="balanced")
    ap.add_argument("--top", type=int, default=3)
    args = ap.parse_args()

    manifest = json.loads((REF / "manifest.json").read_text(encoding="utf-8"))
    tokens = [w for w in re.findall(r"[a-z0-9]+", args.brief.lower()) if len(w) > 2]

    # Resolve design direction from explicit flag or brief domain keywords
    vdir = REF / "visual"
    dir_slug = args.direction.lower()
    if dir_slug == "auto" or not (vdir / "design-directions" / f"{dir_slug}.json").is_file():
        b_low = args.brief.lower()
        if any(k in b_low for k in ("incident", "dashboard", "cluster", "console")): dir_slug = "dashboard"
        elif any(k in b_low for k in ("shop", "cart", "commerce", "roasters", "catalog")): dir_slug = "commerce"
        elif any(k in b_low for k in ("portfolio", "monograph", "architect", "editorial")): dir_slug = "editorial"
        elif any(k in b_low for k in ("docs", "documentation", "sdk", "api", "engine")): dir_slug = "documentation"
        elif any(k in b_low for k in ("mobile", "onboarding", "workspace setup")): dir_slug = "mobile"
        elif any(k in b_low for k in ("intake", "scheduling", "clinic")): dir_slug = "minimal"
        else: dir_slug = "product-led"
    dir_file = vdir / "design-directions" / f"{dir_slug}.json"
    direction = json.loads(dir_file.read_text(encoding="utf-8"))

    pal_slug = direction["recommended_palette"].replace("pal-", "")
    if args.theme == "dark" and pal_slug not in ("dark-graphite", "deep-violet"):
        pal_slug = "dark-graphite"

    visual_bundle = {
        "direction": direction,
        "palette": json.loads((vdir / "palettes" / f"{pal_slug}.json").read_text(encoding="utf-8")),
        "typography": json.loads((vdir / "typography" / f"{direction['recommended_typography'].replace('type-', '')}.json").read_text(encoding="utf-8")),
        "background": json.loads((vdir / "backgrounds" / f"{direction['recommended_background'].replace('bg-', '')}.json").read_text(encoding="utf-8")),
        "layout": json.loads((vdir / "layouts" / f"{direction['recommended_layout'].replace('lay-', '')}.json").read_text(encoding="utf-8")),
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
