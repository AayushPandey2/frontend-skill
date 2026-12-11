---
id: FF-STUDY-0034
schema_version: 1
kind: study
title: "Tactile hardware instrument controls and readout"
summary: "Pair rotary input and a fixed annotated display with immediate feedback."
category: expressive
status: active
compatibility: "Hands-on hardware feel and live web behavior were outside scope."
observations:
- "The OP–1 field guide indexes the hardware overview, encoder commands and working modes separately."
inferences:
- "Map fine adjustment to one input and show its current value and mode in a stable readout."
purposes:
- OPERATE
- LEARN
ambition:
- EXPRESSIVE
intents:
- EXPLORE
- CREATE
scope:
- SURFACE
technical_complexity: moderate
visual_complexity: moderate
interaction: Verify the input path on the adapted surface.
accessibility: Verify keyboard reach, focus, contrast and reduced motion on the adapted surface.
performance: No runtime measurement.
relations:
  INSPIRED_BY:
  - FF-SRC-0023
  - FF-SRC-0050
  COMPLEMENTS:
  - FF-TECH-0078
  - FF-REC-0010
evidence:
- kind: source_inspected
  method: Read publisher documentation
  scope: "The OP–1 field guide indexes the hardware overview, encoder commands and working modes separately."
  result: PASS
  limitations: "Hands-on hardware feel and live web behavior were outside scope."
---

# Tactile hardware instrument controls and readout

## Observed in publisher material

The OP–1 field guide indexes the hardware overview, encoder commands and working modes separately. [OP–1 field guide](https://teenage.engineering/guides/op-1)

## Interpretation

Map fine adjustment to one input and show its current value and mode in a stable readout. Use one labeled wheel or native range control per continuous value and separate buttons for adjacent actions. Use thin wireframe callouts to connect controls to the readout. Update the value and unit at every detent. Give acceptance a short rim pulse or a static highlight under reduced motion. Stack the readout above controls on narrow screens.

## Unverified

Hands-on hardware feel and live web behavior were outside scope.

## Related knowledge

- [FF-SRC-0023](../../sources/brand-objects/te-product.md)
- [FF-SRC-0050](../../sources/motion-space/apple-fluid-interfaces.md)
- [FF-TECH-0078](../../../atlas/product/hardware-patchbay-configurator.md)
- [FF-REC-0010](../../../laboratory/rotary-dial-picker/RECIPE.md)
