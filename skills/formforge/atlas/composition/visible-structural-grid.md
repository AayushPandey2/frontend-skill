---
id: FF-TECH-0001
schema_version: 1
kind: technique
title: Visible structural grid
summary: Expose a few composition seams to connect an editorial argument with its layout.
category: composition
status: active
compatibility: Works with native HTML and CSS. Integrate with approved project tokens.
entry_type: technique
taste_theme: "T01 — Swiss Precision Editorial"
select_when:
- Alignment explains a relationship between prose and a specimen.
avoid_when:
- Guide lines compete with text or controls.
parameters:
- 'Fixed: The figure, caption and prose preserve a single reading sequence.'
- 'Variable: Expose at most two structural seams, with 1px rules and one quiet gutter token.'
- 'Fallback: Use the same meaningful order with the decorative guides hidden.'
responsive: "At 390px stack prose, figure and caption. At 1440px align them to a shared 12-track seam."
purposes:
- INFORM
- EXPERIENCE
- LEARN
ambition:
- RESTRAINED
- EXPRESSIVE
intents:
- CREATE
- REDESIGN
- REFINE
- EXPLORE
- ADAPT
scope:
- SECTION
- SURFACE
technical_complexity: moderate
visual_complexity: moderate
interaction: No added interaction.
accessibility: "Keep guides decorative and away from content. Meet WCAG 2.2 AA for the actual colors and controls. Retain visible focus and a settled state under reduced motion."
performance: Static CSS lines or borders are sufficient.
relations:
  INSPIRED_BY:
  - FF-STUDY-0001
  IMPLEMENTED_BY:
  - FF-REC-0001
  COMPLEMENTS:
  - FF-TECH-0002
evidence:
- kind: static_inspection
  method: Editorial review
  scope: Entry selection and adaptation guidance
  result: PASS
  limitations: No live-agent or browser evaluation.
---

# Visible structural grid

## Taste Signature

Expose a single graphite seam on white stock and use one vermilion tick only when an alignment datum
needs a label.

## Mechanism

Choose the seam that a reader should notice. A long figure rule can make a connection
between a specimen and its caption, while an exposed grid on every unit may obscure the
page. Align to the real track boundaries so line placement remains true when the layout
changes. Use a thin, quiet border and keep it outside the text column. Test with twice the
caption length and let the figure return to normal flow below the working breakpoint.

## Related knowledge

- INSPIRED_BY [FF-STUDY-0001](../../observatory/case-studies/obys-grids.md).
- IMPLEMENTED_BY [FF-REC-0001](../../laboratory/editorial-grid/RECIPE.md).
- COMPLEMENTS [FF-TECH-0002](asymmetric-type.md).
