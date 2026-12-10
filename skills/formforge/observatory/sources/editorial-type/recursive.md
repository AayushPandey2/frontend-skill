---
id: FF-SRC-0041
schema_version: 1
kind: source
title: Recursive Sans and Mono specimen
summary: The official specimen identifies five axes including Casual and Monospace.
category: specimen
status: active
compatibility: Research reference only. Scoped Chromium render evidence.
url: https://www.recursive.design/
creator: Arrow Type, with typeface by Stephen Nixon
purposes:
- INFORM
- EXPERIENCE
- LEARN
ambition:
- RESTRAINED
- EXPRESSIVE
topics:
- typography
- variable-fonts
- layout-stability
accessed_on: '2026-12-03'
availability: INSPECTED
inspected_material: Publisher material on typography, variable-fonts, layout-stability.
license: No font binary bundled. Validate the exact font and its license notice before redistribution.
redistribution: REFERENCE_ONLY
relations: {}
evidence:
- kind: source_inspected
  method: Read the primary publisher’s public text and headings via direct HTML extraction
  scope: The official specimen identifies five axes including Casual and Monospace.
  result: PASS
  limitations: Foundry claims are scoped to within a subfamily. Font files, text shaping, language support
    and measured layout stability were not tested.
- kind: browser_rendered
  method: Inspected local Chromium 150.0.7871.250 captures of the public URL at 1440 × 864 and 390 × 844 CSS
    px
  scope: Desktop controls show a purpose-built strip of type axes. The narrow initial state presents a compact
    visible style selector before the explanatory prose.
  result: PASS
  limitations: Controls and prose were visible. No input changes, outline comparisons or actual metrics tested.
---

# Recursive Sans and Mono specimen

[Primary publisher](https://www.recursive.design/)

## Observed in the source

The official specimen identifies five axes including Casual and Monospace. It states that widths stay fixed within each subfamily while changing Weight, Casual, Slant and Cursive, a property especially relevant to textual states in controls.

**Browser observation.** Desktop controls show a purpose-built strip of type axes. The narrow initial state presents a compact visible style selector before the explanatory prose. Controls and prose were visible. No input changes, outline comparisons or actual metrics tested.

## Transfer to original work

Choose a type axis because it expresses hierarchy or interaction. Verify whether the actual axis ranges preserve text extents before using them in tight repeated layouts.

## Limits and rights

Foundry claims are scoped to within a subfamily. Font files, text shaping, language support and measured layout stability were not tested. No font binary bundled. Validate the exact font and its license notice before redistribution.

## Follow-up

Do state labels reflow at the target sizes when the intended weight, casualness or slant axis changes?
