---
id: FF-TECH-0018
schema_version: 1
kind: technique
title: Serial instrument silhouettes
summary: Keep housing and viewpoint fixed while one readable attachment distinguishes each mode.
category: objects
status: active
compatibility: Adapt to approved project patterns and assets. Keep a text and native fallback.
entry_type: technique
select_when:
- Guide users through sibling states, parts or variants of one object.
avoid_when:
- Changing multiple features together would make the state or relationship ambiguous.
parameters:
- Shared landmark, viewing angle, state-specific geometry, literal label.
responsive: Preserve the named content and actions at narrow widths. Recheck composition and
  control reach after reflow.
purposes:
- LEARN
- INFORM
- EXPERIENCE
ambition:
- RESTRAINED
- EXPRESSIVE
intents:
- CREATE
- REDESIGN
- REFINE
- ADAPT
scope:
- COMPONENT
- SECTION
- SURFACE
technical_complexity: simple
visual_complexity: moderate
interaction: Preserve existing behavior and supply an explicit static or native path.
accessibility: Provide complete labels and captions beside the visual.
performance: Use CSS or an original static image when the mechanism can be read without an interactive
  scene.
relations:
  INSPIRED_BY:
  - FF-STUDY-0017
  - FF-STUDY-0022
  IMPLEMENTED_BY:
  - FF-REC-0006
evidence:
- kind: static_inspection
  method: Reviewed source studies and local implementation constraints
  scope: Selection, adaptation, and fallback rules
  result: PASS
  limitations: Check the linked implementation or phase report for exercised rendering and behavior.
---

# Serial instrument silhouettes

Give a related set one unmistakable landmark. Freeze the housing, scale and viewpoint for a side-by-side comparison, then vary one attachment or gate where its movement explains what changed. Label each mode and state the consequence in ordinary text. Check pairwise distinction at the smallest size, in monochrome and with the illustration removed.

## Related knowledge

- [FF-STUDY-0017](../../observatory/case-studies/objects/serial-object-grammar.md)
- [FF-STUDY-0022](../../observatory/case-studies/objects/shared-geometry-identifiers.md)
- [FF-REC-0006](../../laboratory/mode-instruments/RECIPE.md)
