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
taste_theme: "T02 — Industrial Hardware Instrument"
select_when:
- Guide users through sibling states, parts or variants of one object.
avoid_when:
- Changing multiple features together would make the state or relationship ambiguous.
parameters:
- 'Fixed: Shared housing, viewpoint and state labels remain stable.'
- 'Variable: Vary only the attachment or gate geometry that explains the state.'
- 'Fallback: Use labeled fixed-view stills and plain captions instead of live manipulation.'
responsive: "At 390px stack named states. At 1440px compare aligned silhouettes side by side."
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
accessibility: "Provide complete labels and captions beside the visual. Meet WCAG 2.2 AA for the actual colors and controls. Retain visible focus and a settled state under reduced motion."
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

## Taste Signature

Keep the same matte instrument housing and fixed viewpoint across each mode, with one safety accent
on the changing part.

## Mechanism

Give a related set one unmistakable landmark. Freeze the housing, scale and viewpoint for a side-by-side comparison, then vary one attachment or gate where its movement explains what changed. Label each mode and state the consequence in ordinary text. Check pairwise distinction at the smallest size, in monochrome and with the illustration removed.

## Related knowledge

- [FF-STUDY-0017](../../observatory/case-studies/objects/serial-object-grammar.md)
- [FF-STUDY-0022](../../observatory/case-studies/objects/shared-geometry-identifiers.md)
- [FF-REC-0006](../../laboratory/mode-instruments/RECIPE.md)
