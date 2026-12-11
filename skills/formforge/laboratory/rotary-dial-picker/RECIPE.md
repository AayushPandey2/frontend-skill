---
id: FF-REC-0010
schema_version: 1
kind: recipe
title: "Rotary wheel number picker"
summary: "Pick one frame rate on a scroll-snap dial with distance-based tick falloff."
category: frontend
status: active
compatibility: "CSS scroll snap and inline JavaScript, with a native select baseline."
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
expected_behavior: "Arrow keys, Home, End, taps and drag center options and synchronize the readout with the selected ARIA option."
fallback: "A native select is usable without JavaScript. Reduced motion removes scale and opacity transitions."
verification:
- "Check both endpoints, arrow selection, tap, drag cancellation, and the active descendant after resizing."
purposes:
- OPERATE
- EXPLORE
ambition:
- RESTRAINED
- EXPRESSIVE
intents:
- CREATE
- ADAPT
scope:
- COMPONENT
technical_complexity: moderate
visual_complexity: moderate
interaction: "Arrow keys, Home, End, taps and drag center options and synchronize the readout with the selected ARIA option."
accessibility: "Use native focus and preserve readable text. A native select is usable without JavaScript. Reduced motion removes scale and opacity transitions."
performance: "One inline script measures the seven positions and coalesces scroll updates."
relations:
  COMPLEMENTS:
  - FF-TECH-0041
evidence:
- kind: static_inspection
  method: Review original local HTML, CSS and resource boundaries
  scope: Native controls, fallback and dependency surface
  result: PASS
  limitations: Structural inspection.
- kind: interaction_tested
  method: Chromium at 390px and 1440px with normal and reduced motion
  scope: Arrow, Home and End selection, pointer drag and tap, active-descendant updates and resize.
  result: PASS
  limitations: Chromium only. Screen-reader output was outside scope.
---

# Rotary wheel number picker

Open [demo.html](demo.html) directly and adapt [style.css](style.css) to the project. Try both endpoints with Home and End. Drag, tap and resize the dial, then disable JavaScript to exercise the native select.

## Related knowledge

- [FF-TECH-0041](../../atlas/components/rotary-dial-number-picker.md)
