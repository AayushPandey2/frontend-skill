---
id: FF-TECH-0020
schema_version: 1
kind: technique
title: Reversible chapter sequence
summary: Give orientation, emphasis and settlement distinct jobs while keeping every reading
  step in flow.
category: motion
status: active
compatibility: Adapt to approved project patterns and assets. Keep a text and native fallback.
entry_type: technique
taste_theme: "T01 — Swiss Precision Editorial"
select_when:
- A multi-step reading chapter benefits from one stable reference figure.
avoid_when:
- Sticky positioning would obstruct following content or animation would hide the first usable
  view.
parameters:
- 'Fixed: The route, named steps and complete baseline figure stay available.'
- 'Variable: Choose chapter length, progress boundaries and sticky viewport threshold.'
- 'Fallback: Use the full settled route and all notes under reduced motion or unsupported timelines.'
responsive: "At 390px keep the plate and steps in normal flow. At 1440px a tall viewport may anchor one complete plate as the chapter progresses."
purposes:
- EXPERIENCE
- LEARN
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
accessibility: "Keep text visible in source order and expose the complete static state under reduced motion. Meet WCAG 2.2 AA for the actual colors and controls. Retain visible focus and a settled state under reduced motion."
performance: Animate a contained transform where practical and avoid independent scroll handlers.
relations:
  INSPIRED_BY:
  - FF-STUDY-0027
  - FF-STUDY-0015
  IMPLEMENTED_BY:
  - FF-REC-0007
evidence:
- kind: static_inspection
  method: Reviewed source studies and local implementation constraints
  scope: Selection, adaptation, and fallback rules
  result: PASS
  limitations: Check the linked implementation or phase report for exercised rendering and behavior.
---

# Reversible chapter sequence

## Taste Signature

Sequence the chapter on a white modular field with the plate aligned to a sharp annotation rail.

## Mechanism

Define what each stage explains. Keep the chapter text and complete figure in normal flow first. Enhance a tall, roomy layout with a sticky figure and a scroll-derived progress value. Tie visual properties to that progress so reversing scroll restores the same state. Test a short viewport, keyboard and reduced motion. Keep the full illustrated route useful when the timeline is absent.

## Related knowledge

- [FF-STUDY-0027](../../observatory/case-studies/motion/scroll-chapter-choreography.md)
- [FF-STUDY-0015](../../observatory/case-studies/editorial/artifact-led-portfolio.md)
- [FF-REC-0007](../../laboratory/scroll-chapter/RECIPE.md)
