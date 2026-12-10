---
id: FF-REC-0004
schema_version: 1
kind: recipe
title: Progressive scroll-linked plate reveal
summary: Scale a local figure inside a stable frame with a fully visible static state.
category: frontend
status: active
compatibility: Native CSS view timeline when supported. No animation in reduced motion.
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
expected_behavior: A supporting browser interpolates from scale .94 to 1 within the figure’s entry range.
fallback: Complete static figure when the feature is unavailable or reduced motion is requested.
verification:
- Scroll forward and backward. Check reduced motion, unsupported syntax, caption visibility and stable
  frame geometry.
purposes:
- EXPERIENCE
- LEARN
- INFORM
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
  - FF-TECH-0006
  USES_ASSET:
  - FF-ASSET-0002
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
- kind: interaction_tested
  method: Electron input or media emulation and computed style assertions
  scope: Forward scroll changes transform; reduced motion disables the enhancement
  result: PASS
  limitations: Scoped interaction smoke check in one Chromium engine.
---

# Progressive scroll-linked plate reveal

Open [demo.html](demo.html) directly. Keep the image and caption in normal document flow.
Adjust the range and starting scale in [style.css](style.css). Preserve the feature query
and motion preference check. The named timeline belongs to the figure while its child is
transformed. Swap in an authorized illustrated subject when adapting. Confirm supported
engines with a real scroll check and keep the static picture as the baseline.

## Related knowledge

- COMPLEMENTS [FF-TECH-0006](../../atlas/motion/scroll-linked-reveal.md).
- USES_ASSET [FF-ASSET-0002](../../assets/registration-plate/ASSET.md).
