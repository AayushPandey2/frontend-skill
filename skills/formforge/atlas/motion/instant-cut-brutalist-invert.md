---
id: FF-TECH-0063
schema_version: 1
kind: technique
title: "Instant-cut brutalist invert"
summary: "A complete ink and acid polarity swap gives poster actions a decisive press cue."
category: motion
status: active
compatibility: "Native HTML and CSS or local SVG. Use a single instant state change under reduced motion or forced colors."
entry_type: technique
taste_theme: "T04 — Neo-Brutalist Kinetic Poster"
select_when:
- "A large graphic control needs instant activation feedback."
- "Both foreground and backing pairs are verified."
avoid_when:
- "Repeated updates could strobe across a large screen area."
- "The swap would erase disabled or focus states."
parameters:
- 'Fixed: The control label and target remain the same.'
- 'Variable: Use a 0ms change or at most a 40ms local transition and swap both tokens.'
- 'Fallback: Use a single instant state change under reduced motion or forced colors.'
responsive: "At 390px, limit inversion to the button interior. At 1440px, allow a larger local stamp face without changing nearby regions."
purposes: [PERSUADE, OPERATE]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: simple
visual_complexity: moderate
interaction: "Use native `:active` and a persistent checked state when relevant."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Avoid automatic flashing and keep an independent visible focus outline. Keep focus visible and preserve the settled state under reduced motion."
performance: "Change a local class or CSS state and skip animation across the layout."
---

# Instant-cut brutalist invert

## Taste Signature

Black type on acid flips cleanly into acid type on ink. The hard cut reads like a second printing
plate.

## Mechanism

Apply paired foreground and background variables in `:active` or a checked-state selector. Prefer
0ms and gate an optional short transition on motion preference.

## Failure Modes & Guardrails

- Colors flash across the whole section → restrict the state change to the target.
- The focus ring changes with the fill → give it its own stable color and outline.
