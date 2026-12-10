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
select_when:
- Alignment explains a relationship between prose and a specimen.
avoid_when:
- Guide lines compete with text or controls.
parameters:
- Track count, gutter, content max-width, exposed seam weight.
responsive: Collapse to natural flow on narrow screens. Retain one divider if it still helps.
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
accessibility: Keep guides decorative and away from content.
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

Choose the seam that a reader should notice. A long figure rule can make a connection
between a specimen and its caption, while an exposed grid on every unit may obscure the
page. Align to the real track boundaries so line placement remains true when the layout
changes. Use a thin, quiet border and keep it outside the text column. Test with twice the
caption length and let the figure return to normal flow below the working breakpoint.

## Related knowledge

- INSPIRED_BY [FF-STUDY-0001](../../observatory/case-studies/obys-grids.md).
- IMPLEMENTED_BY [FF-REC-0001](../../laboratory/editorial-grid/RECIPE.md).
- COMPLEMENTS [FF-TECH-0002](asymmetric-type.md).
