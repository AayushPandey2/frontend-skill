---
id: FF-TECH-0019
schema_version: 1
kind: technique
title: Viewpoint with a question
summary: Change the viewpoint only when it answers a placement or mechanism question.
category: objects
status: active
compatibility: Adapt to approved project patterns and assets. Keep a text and native fallback.
entry_type: technique
select_when:
- A product, collection or instrument needs explanation of placement, inside structure or order
  of assembly.
avoid_when:
- The second view adds no distinction the visitor needs or hides comparable references.
parameters:
- Whole-object landmark, target question, crop, viewpoint, annotation order.
responsive: Preserve the named content and actions at narrow widths. Recheck composition and
  control reach after reflow.
purposes:
- LEARN
- EXPLORE
- INFORM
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
accessibility: Give each view a specific text explanation and an equivalent static route.
performance: Start with the fewest stills that explain the object. Measure before shipping a
  live renderer.
relations:
  INSPIRED_BY:
  - FF-STUDY-0018
  - FF-STUDY-0020
  - FF-STUDY-0025
evidence:
- kind: static_inspection
  method: Reviewed source studies and local implementation constraints
  scope: Selection, adaptation, and fallback rules
  result: PASS
  limitations: Check the linked implementation or phase report for exercised rendering and behavior.
---

# Viewpoint with a question

Start with a whole view and one stable landmark. Use a side view to show where an object fits, a cutaway to reveal a concealed relationship, and a fixed pair of views for meaningful comparisons. Match annotations to visible parts in each view. Preserve part names and make the key mechanism available in a still and caption before introducing optional movement.

## Related knowledge

- [FF-STUDY-0018](../../observatory/case-studies/objects/orientation-as-explanation.md)
- [FF-STUDY-0020](../../observatory/case-studies/objects/instrument-explanation.md)
- [FF-STUDY-0025](../../observatory/case-studies/immersive/branching-structures-and-fallback.md)
