---
id: FF-REC-0003
schema_version: 1
kind: recipe
title: Static line-field panel
summary: Layer a local contour background behind an opaque article surface.
category: frontend
status: active
compatibility: Native CSS background with the declared decorative SVG.
technology:
- html
- css
dependencies:
  required: []
  optional: []
files:
- demo.html
- style.css
entrypoint: demo.html
license: MIT
attribution: FORMFORGE Contributors
provenance: Original FORMFORGE implementation.
expected_behavior: Background crop changes with viewport while the opaque reading surface preserves contrast.
fallback: Solid background and readable article remain with a missing or disabled image.
verification:
- Inspect the narrow crop, text against the solid ground, forced colors and the missing-image fallback.
purposes:
- INFORM
- EXPERIENCE
ambition:
- RESTRAINED
- EXPRESSIVE
intents:
- CREATE
- REFINE
- EXTEND
- ADAPT
scope:
- COMPONENT
- SECTION
technical_complexity: simple
visual_complexity: moderate
interaction: See integration and expected behavior.
accessibility: Keep native semantics, visible labels and keyboard access.
performance: No scripts, font downloads or network dependencies.
relations:
  COMPLEMENTS:
  - FF-TECH-0005
  USES_ASSET:
  - FF-ASSET-0001
evidence:
- kind: static_inspection
  method: Source and dependency review
  scope: HTML structure, styles and declared local resources
  result: PASS
  limitations: Does not establish browser behavior or accessibility conformance.
- kind: browser_rendered
  method: Local Electron Chromium 150.0.7871.250 smoke script
  scope: Local demo at 320 and 1100 CSS pixels
  result: PASS
  limitations: Single engine and two widths. No assistive technology or timing profile.
---

# Static line-field panel

Open [demo.html](demo.html) directly. In [style.css](style.css), adapt the ground color,
background position, article max-width and padding to the project. Change the local SVG
stroke separately from text tokens. The field is decorative and contains no information.
Forced-colors mode drops the field. No time-based motion or rendering loop is used.

## Related knowledge

- COMPLEMENTS [FF-TECH-0005](../../atlas/materials/procedural-line-field.md).
- USES_ASSET [FF-ASSET-0001](../../assets/line-field/ASSET.md).
