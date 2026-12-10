---
id: FF-STUDY-0032
schema_version: 1
kind: study
title: Recursive and stable label extents within selected axes
summary: Use weight or personality changes within a documented width condition; verify layout before changing
  the proportional-to-mono relationship.
category: expressive
status: active
compatibility: Arrow Type specimen and documented axes. One preset selection exercised; independent axis
  effects on text layout remain unverified.
observations:
- Arrow Type specifies five axes and matched character widths within the Sans and Mono subfamilies across
  weight, casualness, slant and cursive.
inferences:
- Measure the target shaped string and preserve proportionality while changing an emphasis axis.
purposes:
- INFORM
- OPERATE
- EXPERIENCE
ambition:
- EXPRESSIVE
intents:
- EXPLORE
- CREATE
scope:
- SURFACE
technical_complexity: moderate
visual_complexity: moderate
interaction: Exercised scope in claim register
accessibility: Preserve readable status text and independent state indicators when axes are unavailable.
performance: Font payload and layout or paint cost unmeasured.
relations:
  INSPIRED_BY:
  - FF-SRC-0041
evidence:
- kind: source_inspected
  method: Primary publisher documentation or content
  scope: Arrow Type specifies five axes and matched character widths within the Sans and Mono subfamilies
    across weight, casualness, slant and cursive.
  result: PASS
  limitations: Fontmaker statement scoped to identified family; no generalized variable-font metric claim.
- kind: browser_rendered
  method: Scoped inspection as recorded for those claims
  scope: Claim register C02, C04
  result: PASS
  limitations: See the individual claim limitations.
- kind: interaction_tested
  method: Public input or exercised navigation
  scope: The keyboard-operated selector changed from Default Styles to Mono Casual Light.
  result: PASS
  limitations: Compound preset, with no isolated changes or actual text width measurement.
---

# Recursive and stable label extents within selected axes

**Scope:** Documented mechanism study. Arrow Type specimen and documented axes. One preset selection exercised; independent axis effects on text layout remain unverified.

## Decision

Choose a variable font for a stateful system when typographic contrast helps visitors distinguish roles and the layout can hold predictable extents. Treat fixed metrics as a specific property of a face and axis combination. Measure long localized labels before treating a variant as safe inside a compact control.

## Roles and limits

Stephen Nixon’s Recursive specimen documents five axes: Monospace `MONO` from 0 to 1, Casual `CASL` from 0 to 1, Weight `wght` from 300 to 1000, Slant `slnt` from −15 to 0 and Cursive `CRSV` with off, auto and on behavior. The official specimens use the contrast between upright linear forms and more handwritten outlines to demonstrate tone. The maker documents matched character widths across weight, casualness, slant and cursive within the subfamilies, and shared vertical metrics across Monospace. A change from proportional to monospaced is itself a change in the width relationship. Equal isolated character widths are weaker evidence than actual shaped line widths under the target integration, language and fallback conditions. Letter spacing, line wrapping, term length and fallback deserve their own checks.

In a live keyboard sample the preset control changed from Default Styles to Mono Casual Light. The selection establishes a compound preset change, not the isolated glyph effect of any axis. A computed check on the input field itself showed a 15px size and normal font variation settings in both states; that element does not expose specimen glyph metrics.

Keep proportions and reading order fixed in UI labels that must hold position. Vary one other axis for emphasis and use the mono branch for data and source literals where alignment matters. A field diagnostics dashboard could use heavier consistent-width state labels with true mono measurement IDs. An exhibition essay could move from quiet prose to a casual title style without shifting the navigation underneath. Test small text optical fit and every locale fallback. Animate only where perceptible state change has value, and use an immediate equivalent under reduced motion. Use the licensed font version only after verifying exact distribution requirements, required script coverage and actual subset size. Candidate R05-T38 and R05-A10.


**Sources and credits:** [FF-SRC-0041](../../sources/editorial-type/recursive.md) — Arrow Type, with typeface by Stephen Nixon. Research reference only.

## Claim register

| ID | Classification | Claim | Evidence | Limitation |
| --- | --- | --- | --- | --- |
| C01 | PUBLISHER_DOCUMENTED | Arrow Type specifies five axes and matched character widths within the Sans and Mono subfamilies across weight, casualness, slant and cursive. | Official Recursive specimen, axis and size guidance. | Fontmaker statement scoped to identified family; no generalized variable-font metric claim. |
| C02 | OBSERVED_VISUAL | Axis controls are prominent in the desktop specimen while the narrow initial view presents a compact style selector. | Phase 05 sampled specimen renders. | Control layout, separate from functional axis testing. |
| C03 | OBSERVED_INTERACTION | The keyboard-operated selector changed from Default Styles to Mono Casual Light. | Desktop Recursive live specimen, preset focus and Down/Return. | Compound preset, with no isolated changes or actual text width measurement. |
| C04 | COMPUTED_STYLE | The input control registered 15px and normal font variation settings before and after the preset. | Scoped computed style on the input element. | Input style only, never a measurement of the rendered specimen. |
| C05 | PROPOSED_ADAPTATION | Measure the target shaped string and preserve proportionality while changing an emphasis axis. | Original status and exhibition roles. | Check text enlargement, language, fallback, line widths and maximum string. |
