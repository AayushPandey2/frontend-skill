---
id: FF-REC-0009
schema_version: 1
kind: recipe
title: "Pointer spotlight bento"
summary: "Light a 1px bento border from the pointer while keyboard focus keeps a static ring."
category: frontend
status: active
compatibility: "Native disclosures and one inline PointerEvent handler per card."
technology:
- html
- css
- javascript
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
expected_behavior: "Move a fine pointer across a card to light the rim. Activate any summary to read the note."
fallback: "Keyboard and touch retain native disclosures. Reduced motion leaves a solid rim and disables coordinate updates."
verification:
- "Check the pointer near opposite card corners, then Tab and Enter across all three disclosures with reduced motion on and off."
purposes:
- EXPERIENCE
- EXPLORE
ambition:
- EXPRESSIVE
intents:
- CREATE
- ADAPT
scope:
- SECTION
technical_complexity: simple
visual_complexity: moderate
interaction: "Move a fine pointer across a card to light the rim. Activate any summary to read the note."
accessibility: "Use native focus and preserve readable text. Keyboard and touch retain native disclosures. Reduced motion leaves a solid rim and disables coordinate updates."
performance: "Inline JavaScript only updates local CSS properties."
relations:
  COMPLEMENTS:
  - FF-TECH-0057
evidence:
- kind: static_inspection
  method: Review original local HTML, CSS and resource boundaries
  scope: Native controls, fallback and dependency surface
  result: PASS
  limitations: Structural inspection.
- kind: interaction_tested
  method: Chromium at 390px and 1440px with normal and reduced motion
  scope: Tab and Enter disclosure flow, pointer coordinates and the static reduced-motion rim.
  result: PASS
  limitations: Chromium only. Screen-reader output was outside scope.
---

# Pointer spotlight bento

Open [demo.html](demo.html) directly and adapt [style.css](style.css) to the project. Tab and Enter open each note. Move a fine pointer along the rim, then enable reduced motion and check the solid border.

## Related knowledge

- [FF-TECH-0057](../../atlas/materials/spotlight-hairline-obsidian.md)
