---
id: FF-TECH-0092
schema_version: 1
kind: technique
title: "Legible typography over glass"
summary: "Weight-compensated type stays crisp across translucent planes with a measured neutral backing scrim."
category: typography
status: active
compatibility: "Native HTML and CSS or local SVG. Use opaque surface and text tokens when transparency or filtering is unavailable."
entry_type: technique
taste_theme: "T09 — Spatial Glass & Optical Refraction"
select_when:
- "Short labels sit on glass with known light and dark backdrop limits."
- "The contrast floor can be set independently of decorative vibrancy."
avoid_when:
- "User media can make every label land over a different tonal range."
- "Thin type must remain white on uncontrolled translucent regions."
parameters:
- 'Fixed: Foreground and focus never depend on the blur layer.'
- 'Variable: Use a medium weight, modest tracking and a per-theme scrim behind the text.'
- 'Fallback: Use opaque surface and text tokens when transparency or filtering is unavailable.'
responsive: "At 390px, increase backing opacity and wrap labels at the full available width. At 1440px, use local scrims aligned to the label and its active area."
purposes: [OPERATE, INFORM, EXPERIENCE]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: moderate
visual_complexity: moderate
interaction: "Links and fields use stable text size and strong focus outlines outside the scrim."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Measure against extreme composited backdrop colors and honor forced colors. Keep focus visible and preserve the settled state under reduced motion."
performance: "Use static text and one bounded scrim per group without font-animation work."
---

# Legible typography over glass

## Taste Signature

Glancing ice-blue edges surround type that looks cut cleanly through the pane. A neutral shadowed
strip carries the ink consistently.

## Mechanism

Pair measured foreground and scrim tokens. Place a solid or translucent CSS layer immediately
beneath live type, and apply optional backdrop blur to adjacent decoration only.

## Failure Modes & Guardrails

- A light patch washes out type → raise scrim opacity or switch to a solid backing.
- Weight overrides change the line count → test real labels with the strongest supported weight.
