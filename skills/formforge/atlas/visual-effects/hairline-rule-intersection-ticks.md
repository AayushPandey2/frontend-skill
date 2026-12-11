---
id: FF-TECH-0094
schema_version: 1
kind: technique
title: "Hairline rule intersection ticks"
summary: "Sparse one-pixel crosshair ticks mark selected intersections of a real modular grid."
category: visual-effects
status: active
compatibility: "Native HTML and CSS or local SVG. Use plain divider lines where extra marks would clutter."
entry_type: technique
taste_theme: "T01 — Swiss Precision Editorial"
select_when:
- "A diagram or specimen needs coordinate cues."
- "Two or three actual alignment points explain the composition."
avoid_when:
- "Every crossing would be labeled with ornamental marks."
- "Crosshairs resemble plotted values or interactive targets."
parameters:
- 'Fixed: Ticks sit on measured structural intersections.'
- 'Variable: Use two 8px hairlines per plus and a single accent at the primary point.'
- 'Fallback: Use plain divider lines where extra marks would clutter.'
responsive: "At 390px, keep one essential intersection cue beside the figure. At 1440px, mark a few visible crossings across the full grid."
purposes: [INFORM, LEARN]
ambition: [RESTRAINED]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: simple
visual_complexity: moderate
interaction: "Ticks are decorative and accept no pointer events."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Keep focus and content away from ticks and state important measurements in text. Keep focus visible and preserve the settled state under reduced motion."
performance: "Draw static CSS strokes without observers or scripting."
---

# Hairline rule intersection ticks

## Taste Signature

Quiet graphite strokes resemble architectural register marks. One vermilion plus makes the reference
intersection explicit.

## Mechanism

Place a Grid-aligned pseudo-element at each selected guide. Draw each plus with perpendicular
`linear-gradient()` strips or two borders and use the same origin as the underlying tracks.

## Failure Modes & Guardrails

- The ticks appear misaligned → compute their grid area from shared track definitions.
- Markers compete with data → remove them from the plot and keep only the outer datum.
