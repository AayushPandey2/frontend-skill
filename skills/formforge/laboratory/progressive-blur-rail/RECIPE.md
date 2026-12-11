---
id: FF-REC-0008
schema_version: 1
kind: recipe
title: "Progressive blur showcase rail"
summary: "Apply localized layered backdrop blur at both rail edges and behind readable artwork captions."
category: frontend
status: active
compatibility: "Local CSS layers enhance an ordinary horizontal scroll area."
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
expected_behavior: "The focusable rail scrolls natively. Blur rises at the edges and behind each solid caption."
fallback: "The rail and solid captions remain usable without backdrop filters or masks. Reduced motion disables scroll snapping."
verification:
- "Tab to the rail, use both horizontal arrows, and scroll to the final caption under both motion preferences."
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
interaction: "The focusable rail scrolls natively. Blur rises at the edges and behind each solid caption."
accessibility: "Use native focus and preserve readable text. The rail and solid captions remain usable without backdrop filters or masks. Reduced motion disables scroll snapping."
performance: "No JavaScript. Scroll is confined to the rail."
relations:
  COMPLEMENTS:
  - FF-TECH-0101
evidence:
- kind: static_inspection
  method: Review original local HTML, CSS and resource boundaries
  scope: Native controls, fallback and dependency surface
  result: PASS
  limitations: Structural inspection.
- kind: interaction_tested
  method: Chromium at 390px and 1440px with normal and reduced motion
  scope: Native horizontal arrow scrolling and layered blur with a visible static caption.
  result: PASS
  limitations: Chromium only. Screen-reader output was outside scope.
---

# Progressive blur showcase rail

Open [demo.html](demo.html) directly and adapt [style.css](style.css) to the project. Arrow through the focusable rail. Disable backdrop filters to check that the captions stay readable.

## Related knowledge

- [FF-TECH-0101](../../atlas/visual-effects/progressive-edge-blur-mask.md)
