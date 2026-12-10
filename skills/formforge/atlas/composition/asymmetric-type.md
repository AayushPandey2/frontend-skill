---
id: FF-TECH-0002
schema_version: 1
kind: technique
title: Asymmetric typography
summary: Offset a display block against a quiet measure while keeping a clear reading sequence.
category: composition
status: active
compatibility: Works with native HTML and CSS. Integrate with approved project tokens.
entry_type: technique
select_when:
- A distinct editorial hierarchy warrants one prominent offset.
avoid_when:
- The offset separates labels from controls or leaves too little room for localization.
parameters:
- Dominant start edge, counterweight, measure and minimum gap.
responsive: Remove the offset before compressing text. Keep heading before figure and caption.
purposes:
- EXPERIENCE
- INFORM
- PERSUADE
ambition:
- EXPRESSIVE
- EXPERIMENTAL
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
accessibility: Keep the DOM sequence meaningful and test zoom and wrapping.
performance: Use existing typefaces and a fluid size cap.
relations:
  INSPIRED_BY:
  - FF-STUDY-0001
  IMPLEMENTED_BY:
  - FF-REC-0001
  COMPLEMENTS:
  - FF-TECH-0001
evidence:
- kind: static_inspection
  method: Editorial review
  scope: Entry selection and adaptation guidance
  result: PASS
  limitations: No live-agent or browser evaluation.
---

# Asymmetric typography

Create two spatial roles: the large heading establishes the proposition and the body
copy explains it. Anchor the heading to one side, then offset the figure toward the opposite
side without overlapping the copy. Let white space absorb the imbalance. Compare with a
symmetric fallback using real long text. A heading with one orphaned word or a caption that
appears attached to the wrong image signals an excessive offset.

## Related knowledge

- INSPIRED_BY [FF-STUDY-0001](../../observatory/case-studies/obys-grids.md).
- IMPLEMENTED_BY [FF-REC-0001](../../laboratory/editorial-grid/RECIPE.md).
- COMPLEMENTS [FF-TECH-0001](visible-structural-grid.md).
