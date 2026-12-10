---
id: FF-REC-0001
schema_version: 1
kind: recipe
title: Responsive editorial grid
summary: Offset a figure on a 12-track composition that reads in order on mobile.
category: frontend
status: active
compatibility: Native grid with document-flow base. Requires the declared plate SVG.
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
expected_behavior: Wide layout places title, figure and secondary section on separate track spans.
fallback: Single-column document flow.
verification:
- Check 320px and 1100px widths, long titles, source order and figure alt text.
purposes:
- INFORM
- LEARN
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
  - FF-TECH-0001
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
---

# Responsive editorial grid

Open [demo.html](demo.html) directly. Keep the header, figure and section in reading
order. Copy [style.css](style.css) and the declared plate or substitute approved media with
accurate alternative text. Vary the 52rem breakpoint, track spans, text measure and
gutter together. The visible seam is the figure’s top rule. Scope the demo’s root styles
when integrating it. No motion or JavaScript is required.

## Related knowledge

- COMPLEMENTS [FF-TECH-0001](../../atlas/composition/visible-structural-grid.md).
- USES_ASSET [FF-ASSET-0002](../../assets/registration-plate/ASSET.md).
