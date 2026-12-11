---
id: FF-TECH-0037
schema_version: 1
kind: technique
title: "Botanical earth OKLCH ramp"
summary: "Relative OKLCH derives gentle sage and clay states alongside a neutral linen reading token."
category: color
status: active
compatibility: "Native HTML and CSS or local SVG. Use precomputed sRGB pairs if relative color is unsupported."
entry_type: technique
taste_theme: "T07 — Botanical / Organic Soft Surface"
select_when:
- "A botanical or personal workspace needs calm state variations."
- "The design already pairs each surface with an ink token."
avoid_when:
- "Raw lightness steps would substitute for contrast checks."
- "Hue alone would identify completion or an error."
parameters:
- 'Fixed: Linen and ink remain stable as swatches change.'
- 'Variable: Start with a sage base and derive controlled lightness and chroma steps around it.'
- 'Fallback: Use precomputed sRGB pairs if relative color is unsupported.'
responsive: "At 390px, use linen for scrolling prose and one clay or sage state fill per item. At 1440px, use a second tinted column for comparison while preserving paired ink."
purposes: [INFORM, EXPERIENCE]
ambition: [RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SURFACE]
technical_complexity: moderate
visual_complexity: moderate
interaction: "Pair selected fills with a label, icon or selected border."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Measure composited WCAG contrast after deriving each state and focus token. Keep focus visible and preserve the settled state under reduced motion."
performance: "Reuse custom properties through the cascade and avoid animating their values."
---

# Botanical earth OKLCH ramp

## Taste Signature

Sage reads as leaf tone, muted clay reads as kiln-fired earth and linen keeps the margin warm.
Lightness changes feel gradual across each family.

## Mechanism

Declare sRGB defaults and guard `oklch(from var(--sage) calc(l + .08) calc(c * .8) h)` with
`@supports (color: oklch(from red l c h))`. Measure actual foreground pairs and reduce chroma before
clipping.

## Failure Modes & Guardrails

- A pale fill becomes unusable beneath small labels → darken the paired ink.
- Gamut mapping shifts the earthy hue → lower chroma at fixed lightness.
