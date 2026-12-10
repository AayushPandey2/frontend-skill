---
id: FF-REC-0002
schema_version: 1
kind: recipe
title: Operational disclosure queue
summary: Show actionable status in a compact list with native expandable notes.
category: frontend
status: active
compatibility: Native details and summary. No framework dependencies.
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
expected_behavior: Each summary opens its own note while title, status and owner remain visible.
fallback: Document order and native disclosure. No script needed.
verification:
- Tab to each summary and use Enter or Space. Test multiple open rows and 320px wrapping.
purposes:
- OPERATE
- EXPLORE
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
  - FF-TECH-0004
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
  scope: First disclosure responds to focused Enter
  result: PASS
  limitations: Scoped interaction smoke check in one Chromium engine.
---

# Operational disclosure queue

Open [demo.html](demo.html) directly. Adopt [style.css](style.css) selectively.
Map labels and states to actual approved data. The example contains fictional records.
Use the project's existing disclosure if it meets the interaction contract. Avoid
putting buttons inside summary. A visible focus ring and textual states supplement
color. Narrow layouts stack owner metadata and preserve each record’s title and state.

## Related knowledge

- COMPLEMENTS [FF-TECH-0004](../../atlas/product/controlled-density.md).
