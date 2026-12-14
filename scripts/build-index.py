#!/usr/bin/env python3
"""Aggregate references/ entries into references/manifest.json and portable catalog-index.md."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REF = ROOT / "references"
SKILL_REF = ROOT / "skills/formforge/references"

def build():
    components = {"accepted": [], "candidate": [], "rejected": []}
    for meta_path in sorted((REF / "components").glob("*/*/metadata.json")):
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        rel = str(meta_path.parent.relative_to(ROOT))
        entry = {
            "id": meta["id"],
            "title": meta["title"],
            "family": meta["family"],
            "role": meta["role"],
            "semantic_role": meta["semantic_role"],
            "path": rel,
            "adapted_files": [
                f"{rel}/adapted/component.html",
                f"{rel}/adapted/component.css",
                f"{rel}/adapted/component.js",
            ],
            "preview_path": f"{rel}/preview/index.html",
            "readme_path": f"{rel}/README.md",
            "provenance_type": meta["provenance"]["provenance_type"],
            "license": meta["provenance"]["license"],
            "license_notice": meta["provenance"]["license_notice"],
            "raw_source_sha256": meta["provenance"]["raw_source_sha256"],
            "adapted_sha256": meta["provenance"]["adapted_sha256"],
            "signature_selectors": meta["signature_selectors"],
            "tags": meta["tags"],
            "score": meta.get("score"),
            "version": meta.get("version", "2.0.0"),
            "motion_class": meta.get("motion_class", "static"),
            "motion_intensity": meta.get("motion_intensity", "none"),
            "event_trigger": meta.get("event_trigger", "none"),
            "duration_ms": meta.get("duration_ms", 0),
            "easing": meta.get("easing", "none"),
            "interruption_safe": meta.get("interruption_safe", True),
            "reduced_motion_path": meta.get("reduced_motion_path", "static-instant-state"),
            "fallback_path": meta.get("fallback_path", f"{rel}/adapted/component.html"),
            "version_hash": meta.get("version_hash", meta["provenance"]["adapted_sha256"]),
            "status": meta.get("status", "candidate"),
            "verification_status": meta.get("verification", {}).get("status", "NOT_RUN"),
            "applied_in": meta.get("applied_in", []),
        }
        bucket = entry["status"] if entry["status"] in components else "candidate"
        components[bucket].append(entry)

    visual = {}
    for sec in ("design-directions", "backgrounds", "palettes", "typography", "layouts", "sections", "motion"):
        rows = []
        sdir = REF / "visual" / sec
        if sdir.is_dir():
            for p in sorted(sdir.glob("*.json")):
                d = json.loads(p.read_text(encoding="utf-8"))
                rows.append({"id": d["id"], "title": d["title"], "slug": d.get("slug", p.stem), "path": str(p.relative_to(ROOT)), "status": d.get("status", "accepted")})
        visual[sec] = rows

    svg_assets = sorted(str(p.relative_to(ROOT)) for p in (REF / "assets").glob("*/ASSET.md"))
    lab_recipes = sorted(str(p.relative_to(ROOT)) for p in (REF / "laboratory").glob("*/RECIPE.md"))

    manifest = {
        "schema_version": "2.0.0",
        "counts": {
            "components_accepted": len(components["accepted"]),
            "components_static": sum(1 for c in components["accepted"] if c.get("motion_class") == "static"),
            "components_animated": sum(1 for c in components["accepted"] if c.get("motion_class") != "static"),
            "components_candidate": len(components["candidate"]),
            "components_rejected": len(components["rejected"]),
            "assets_svg": len(svg_assets),
            "laboratory_recipes": len(lab_recipes),
            **{f"visual_{k}": len(v) for k, v in visual.items()},
        },
        "components": components,
        "visual": visual,
        "assets_svg": svg_assets,
        "laboratory_recipes": lab_recipes,
    }
    (REF / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")

    # Compact portable catalog summary inside skills/formforge/references/ (zero escaping links!)
    by_fam = {}
    for c in components["accepted"]:
        by_fam.setdefault(c["family"], []).append(c["id"])
    lines = [
        "# Portable Reference Catalog Index",
        "",
        "Compact offline/standalone index of Formforge visual systems and UI primitive families.",
        "When executing inside the source repository, query live local implementations via `scripts/retrieve-references.py` and verify integration with `scripts/check-reference-usage.py`.",
        "",
        f"Source MIT Archive: [Uiverse Galaxy](https://github.com/uiverse-io/galaxy) · Accessibility Contract: [W3C WAI-ARIA APG](https://www.w3.org/WAI/ARIA/apg/patterns/)",
        "",
        "## Mandatory Runtime Retrieval Command",
        "",
        "```sh",
        "python3 scripts/retrieve-references.py --brief \"SaaS billing landing\" --direction product-led --families buttons,tabs-segments,cards,forms,accordions --top 3",
        "```",
        "",
        f"## Component Families ({len(by_fam)} active families, {len(components['accepted'])} accepted primitives)",
        "",
        "| Family | Approved IDs |",
        "| --- | --- |",
    ]
    for fam in sorted(by_fam):
        ids_str = ", ".join(f"`{x}`" for x in by_fam[fam])
        lines.append(f"| `{fam}` ({len(by_fam[fam])}) | {ids_str} |")
    lines += [
        "",
        "## Visual Design Registries (10 entries each)",
        "",
        "- **Design Directions**: " + ", ".join(f"`{x['id']}`" for x in visual["design-directions"]),
        "- **Palettes (WCAG AA >= 4.5:1)**: " + ", ".join(f"`{x['id']}`" for x in visual["palettes"]),
        "- **Typography Systems**: " + ", ".join(f"`{x['id']}`" for x in visual["typography"]),
        "- **Backgrounds (CSS-native)**: " + ", ".join(f"`{x['id']}`" for x in visual["backgrounds"]),
        "- **Layouts**: " + ", ".join(f"`{x['id']}`" for x in visual["layouts"]),
        "- **Motion Primitives**: " + ", ".join(f"`{x['id']}`" for x in visual["motion"]),
        "",
    ]
    (SKILL_REF / "catalog-index.md").write_text("\n".join(lines), encoding="utf-8")
    print(json.dumps(manifest["counts"], indent=2))

if __name__ == "__main__":
    build()