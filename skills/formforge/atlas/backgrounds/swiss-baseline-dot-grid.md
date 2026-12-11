---
id: FF-TECH-0024
schema_version: 1
kind: technique
title: "Swiss baseline dot grid"
summary: "Sparse dots expose the same module that aligns editorial figures, dimensions and captions."
category: backgrounds
status: active
compatibility: "Native HTML and CSS or local SVG. Use a solid paper token if dots merge at zoom."
entry_type: technique
taste_theme: "T01 — Swiss Precision Editorial"
select_when:
- "A facade or specimen needs visible shared measurements."
- "An 8px spacing system already governs the page."
avoid_when:
- "A second grid would contradict the content grid."
- "Precision data uses dots as marks in the same area."
parameters:
- 'Fixed: Dot and track origins share one gutter.'
- 'Variable: 8px submodule, 24px visible repeat, 1px dots and one vermilion datum.'
- 'Fallback: Use a solid paper token if dots merge at zoom.'
responsive: "At 390px, keep an 8px rhythm and show dots only in the side margin. At 1440px, align dot origins to eight modular content tracks."
purposes: [INFORM, LEARN]
ambition: [RESTRAINED]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SECTION, SURFACE]
technical_complexity: simple
visual_complexity: minimal
interaction: "The decorative layer accepts no pointer input."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Keep grid details out of accessible names and preserve native link order. Keep focus visible and preserve the settled state under reduced motion."
performance: "Paint one static gradient and skip animated background position."
---

# Swiss baseline dot grid

## Taste Signature

Tiny graphite points turn the margin into an architectural measuring surface. One vermilion datum
marks the origin on neutral stock.

## Mechanism

Give the section Grid tracks and a shared `--gutter`. Paint a padded pseudo-element with
`radial-gradient(circle, currentColor 0 1px, transparent 1.25px)` on a 24px repeat. Translate its
origin by the same gutter token.

## Failure Modes & Guardrails

- Dots drift off captions → derive both origins from the grid gutter.
- The margin resembles a data scatterplot → move the dots outside the plotting region.
