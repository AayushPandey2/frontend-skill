---
id: FF-TECH-0110
schema_version: 1
kind: technique
title: "Spatial glass optics"
summary: "Bounded translucent planes, specular rims and tested tint variants create a coherent optical hierarchy."
category: visual-languages
status: active
compatibility: "Native HTML and CSS or local SVG. Use opaque panes and settled layouts under reduced motion, forced colors or unsupported filters."
entry_type: pattern
taste_theme: "T09 — Spatial Glass & Optical Refraction"
select_when:
- "A spatial surface benefits from a stable tool plane and a clear depth cue."
- "Backdrops and tint limits can be defined and tested."
avoid_when:
- "A moving viewport would make controls hard to reach or read."
- "Every surface would use a costly blur or translucent backing."
parameters:
- 'Fixed: Every reading surface and focus ring has a verified opaque alternative.'
- 'Variable: Use two depth levels, 1px specular edges, restrained P3 tint and one localized blur.'
- 'Fallback: Use opaque panes and settled layouts under reduced motion, forced colors or unsupported filters.'
responsive: "At 390px, use one opaque reading column with minimal rim detail. At 1440px, use one stationary glass utility plane and a separately bounded content plane."
purposes: [EXPERIENCE, EXPLORE, PERSUADE]
ambition: [EXPRESSIVE, EXPERIMENTAL]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SURFACE]
technical_complexity: moderate
visual_complexity: rich
interaction: "Offer visible navigation and gesture alternatives and preserve focus outside transformed media."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Check worst-case composited colors and never use translucency alone to mark state. Keep focus visible and preserve the settled state under reduced motion."
performance: "Limit blur to a small utility zone and animate transforms only when appropriate."
---

# Spatial glass optics

## Taste Signature

Cool refractions catch on the edge of glass while an opaque interior carries the ink. Parallax
belongs to the scene and the tools stay anchored.

## Mechanism

Set sRGB surface tokens first and add optional P3 accents behind gamut and syntax checks. Use scoped
`backdrop-filter` and CSS transforms only as enhancements to an existing semantic layout.

## Failure Modes & Guardrails

- Too many translucent sheets obscure hierarchy → keep a single glass control plane.
- Tool focus follows the camera offscreen → mount navigation outside the transformed stage.
