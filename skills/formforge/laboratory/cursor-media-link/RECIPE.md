---
id: FF-REC-0011
schema_version: 1
kind: recipe
title: "Cursor media links"
summary: "Preview two linked field plates on hover or focus within viewport bounds."
category: frontend
status: active
compatibility: "Inline JavaScript positions an illustrated preview; ordinary links point to in-flow figures."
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
expected_behavior: "Fine-pointer hover follows horizontal position, focus anchors to the link, and Escape dismisses the preview. Enter follows the link."
fallback: "On touch or without JavaScript, links reach the same illustrations. Reduced motion fixes the preview to its link and removes the fade."
verification:
- "Tab through links, dismiss with Escape, enter the preview with the pointer, and follow links near viewport edges."
purposes:
- INFORM
- EXPLORE
ambition:
- EXPRESSIVE
intents:
- CREATE
- ADAPT
scope:
- COMPONENT
technical_complexity: moderate
visual_complexity: moderate
interaction: "Fine-pointer hover follows horizontal position, focus anchors to the link, and Escape dismisses the preview. Enter follows the link."
accessibility: "Use native focus and preserve readable text. On touch or without JavaScript, links reach the same illustrations. Reduced motion fixes the preview to its link and removes the fade."
performance: "Inline JavaScript reuses the local artwork styles and inserts only text into the preview."
relations:
  COMPLEMENTS:
  - FF-TECH-0076
evidence:
- kind: static_inspection
  method: Review original local HTML, CSS and resource boundaries
  scope: Native controls, fallback and dependency surface
  result: PASS
  limitations: Structural inspection.
- kind: interaction_tested
  method: Chromium at 390px and 1440px with normal and reduced motion
  scope: Hover and focus preview, viewport clamping, Escape dismissal and Enter navigation.
  result: PASS
  limitations: Chromium only. Screen-reader output was outside scope.
---

# Cursor media links

Open [demo.html](demo.html) directly and adapt [style.css](style.css) to the project. Tab to each link, dismiss the preview with Escape and follow the link with Enter. Hover into the preview and test a short viewport.

## Related knowledge

- [FF-TECH-0076](../../atlas/objects/floating-glass-preview-card.md)
