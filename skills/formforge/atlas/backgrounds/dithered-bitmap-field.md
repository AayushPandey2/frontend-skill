---
id: FF-TECH-0030
schema_version: 1
kind: technique
title: "Dithered bitmap field"
summary: "A tiled Bayer threshold pattern steps from sparse pixel dots to a dense retro edge."
category: backgrounds
status: active
compatibility: "Native HTML and CSS or local SVG. Use a solid charcoal border when pixels blur or forced colors apply."
entry_type: technique
taste_theme: "T08 — Retro-Futurist Pixel & Terminal"
select_when:
- "A terminal-themed stage needs texture outside its work area."
- "The silhouette can read in one-bit geometry."
avoid_when:
- "A photograph depends on fine tonal gradation."
- "The tile would be scaled fractionally over changing zoom."
parameters:
- 'Fixed: Tile coordinates stay on integer CSS pixels.'
- 'Variable: Use a 4×4 threshold ordering at 2px per cell, with an optional 8px or 13px second repeat in a separate edge strip.'
- 'Fallback: Use a solid charcoal border when pixels blur or forced colors apply.'
responsive: "At 390px, keep a single 16px dither border below the pane. At 1440px, use two density bands around a solid center."
purposes: [EXPERIENCE, EXPLORE]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SECTION, SURFACE]
technical_complexity: simple
visual_complexity: moderate
interaction: "The field is inert and panel headers remain ordinary text."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Keep the dither out of keyboard states and draw focus on a solid panel. Keep focus visible and preserve the settled state under reduced motion."
performance: "Tile one tiny local SVG and keep it still."
---

# Dithered bitmap field

## Taste Signature

Phosphor-dim dots build in discrete steps like an early bitmap backdrop. A flat charcoal center
contains the actual terminal.

## Mechanism

Author a small SVG pattern using an integer `viewBox` and crisp rectangles in Bayer order. Use
denser threshold tiles for edge strips and repeat them with CSS at integer multiples.

## Failure Modes & Guardrails

- Tiles shimmer at fractional zoom → switch to a solid border.
- Dither looks like a disabled state → move it outside control surfaces.
