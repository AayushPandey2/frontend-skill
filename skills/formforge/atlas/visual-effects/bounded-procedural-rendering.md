---
id: FF-TECH-0023
schema_version: 1
kind: technique
title: Bounded procedural rendering
summary: Compare a seeded still, CPU drawing and GPU drawing before introducing a live effect.
category: visual-effects
status: active
compatibility: Adapt to approved project patterns and assets. Keep a text and native fallback.
entry_type: technique
taste_theme: "T05 — Dark Telemetry & Command Deck"
select_when:
- The field needs controlled variation or user-selected parameters that a fixed background cannot
  express.
avoid_when:
- The visual is static decoration and an existing image, gradient or native effect achieves
  the same job.
parameters:
- 'Fixed: Keep live labels, state and actions independent of any procedural effect.'
- 'Variable: Choose seed, field function, draw triggers, resolution and measured renderer.'
- 'Fallback: Use a seeded still or optional static CSS and omit persistent motion.'
responsive: "At 390px use a seeded still or a bounded graphic slot. At 1440px allow one profiled effect inside a fixed-size stage without moving labels."
purposes:
- EXPERIENCE
- LEARN
- EXPLORE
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
technical_complexity: moderate
visual_complexity: moderate
interaction: Preserve existing behavior and supply an explicit static or native path.
accessibility: "Keep graphics supplemental, preserve text and named controls, and omit persistent animation by default. Meet WCAG 2.2 AA for the actual colors and controls. Retain visible focus and a settled state under reduced motion."
performance: Benchmark CPU and GPU paths in context. Keep display scale separate from render
  resolution.
relations:
  INSPIRED_BY:
  - FF-STUDY-0029
  - FF-STUDY-0025
  - FF-STUDY-0026
evidence:
- kind: static_inspection
  method: Reviewed source studies and local implementation constraints
  scope: Selection, adaptation, and fallback rules
  result: PASS
  limitations: Check the linked implementation or phase report for exercised rendering and behavior.
---

# Bounded procedural rendering

## Taste Signature

Keep procedural marks on a low-glare telemetry plane behind a labeled readout.

## Mechanism

Define the seed, coordinate domain, exact image dimensions and readable fallback first. Make the generator independent of elapsed time when the design only needs a single render. Choose Canvas for a small field that rarely changes, or a shader for repeated independent pixel work when measured behavior supports it. Cap pixel dimensions, release resources after a draw-only task and provide a static path for an unavailable or lost context.

For a silhouette dissolve, start with the complete still. Use a seeded set of bounded
points on a local Canvas as an optional enhancement and stop drawing when the figure is
offscreen. Show the same still under reduced motion or on context loss.

## Related knowledge

- [FF-STUDY-0029](../../observatory/case-studies/computational/procedural-field-selection.md)
- [FF-STUDY-0025](../../observatory/case-studies/immersive/branching-structures-and-fallback.md)
- [FF-STUDY-0026](../../observatory/case-studies/immersive/cinematic-asset-stage-boundaries.md)
