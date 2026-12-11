---
id: FF-REC-0012
schema_version: 1
kind: recipe
title: "Diagonal split hero"
summary: "Pair a diagonal media mask with oversized backdrop type and a clear reading order."
category: frontend
status: active
compatibility: "Native Grid and clip-path on the media only."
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
expected_behavior: "The wide hero pairs a left-aligned heading and clipped illustration. Narrow screens stack the same content with an unmasked plate."
fallback: "Without clip-path the plate stays rectangular. The composition is static under every motion preference."
verification:
- "Compare the split at wide and narrow widths, then Tab to the link and use Enter to focus the reading section."
purposes:
- PERSUADE
- EXPERIENCE
ambition:
- EXPRESSIVE
intents:
- CREATE
- ADAPT
scope:
- SECTION
technical_complexity: simple
visual_complexity: moderate
interaction: "The wide hero pairs a left-aligned heading and clipped illustration. Narrow screens stack the same content with an unmasked plate."
accessibility: "Use native focus and preserve readable text. Without clip-path the plate stays rectangular. The composition is static under every motion preference."
performance: "No JavaScript. All artwork uses original CSS gradients."
relations:
  COMPLEMENTS:
  - FF-TECH-0049
  - FF-TECH-0087
evidence:
- kind: static_inspection
  method: Review original local HTML, CSS and resource boundaries
  scope: Native controls, fallback and dependency surface
  result: PASS
  limitations: Structural inspection.
- kind: interaction_tested
  method: Chromium at 390px and 1440px with normal and reduced motion
  scope: Wide diagonal mask, narrow stack and keyboard navigation to the reading section.
  result: PASS
  limitations: Chromium only. Screen-reader output was outside scope.
---

# Diagonal split hero

Open [demo.html](demo.html) directly and adapt [style.css](style.css) to the project. Check the wide mask and narrow stack. Tab to the link and press Enter to reach the reading section.

## Related knowledge

- [FF-TECH-0049](../../atlas/composition/cinematic-diagonal-split-hero.md)
- [FF-TECH-0087](../../atlas/typography/giant-watermark-backdrop-type.md)
