---
id: FF-TECH-0052
schema_version: 1
kind: technique
title: "Freeform spatial pinboard"
summary: "A bounded collage uses pan and zoom behind stationary glass utility controls and a readable item count."
category: composition
status: active
compatibility: "Native HTML and CSS with optional local JavaScript. Use a complete linear list and instant camera changes when motion is reduced."
entry_type: pattern
taste_theme: "T09 — Spatial Glass & Optical Refraction"
select_when:
- "Spatial proximity illustrates relationships between media cards."
- "Every item also has a direct index entry."
avoid_when:
- "Required discovery depends on a gesture alone."
- "Free positioning would hide selection or leave the camera adrift."
parameters:
- 'Fixed: Item IDs, order, scope of count and direct links stay stable.'
- 'Variable: Use one bounded camera, 0.5–2× zoom and a fixed-radius reset control.'
- 'Fallback: Use a complete linear list and instant camera changes when motion is reduced.'
responsive: "At 390px, default to the linear item view and offer a separate bounded stage. At 1440px, show the stage with a fixed HUD and a quick list toggle."
purposes: [EXPLORE, EXPERIENCE]
ambition: [EXPERIMENTAL]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SECTION, SURFACE]
technical_complexity: advanced
visual_complexity: rich
interaction: "Pan, zoom and reset via buttons as well as pointer gestures. Keep focus routed to stable item links."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Keep toolbar contrast independent of the collage and never trap keyboard users in the canvas. Keep focus visible and preserve the settled state under reduced motion."
performance: "Move one wrapper transform per frame and derive counts after the camera state settles."
---

# Freeform spatial pinboard

## Taste Signature

Translucent controls sit on a fixed optical plane while cards recede behind them. Subtle depth and
the visible count make the board feel spatial without removing landmarks.

## Mechanism

Render the item list first. Enhance an absolute-positioned stage with one `transform` and clamp
camera coordinates against bounds. Keep the toolbar outside the transformed ancestor and derive
visible counts from card intersections. A receding grid can use a static perspective transform on a
decorative layer under the cards. Flatten the grid when motion is reduced and keep utility
navigation on the fixed plane.

## Failure Modes & Guardrails

- Keyboard focus enters an offscreen card → bring its stage position into view or select its list counterpart.
- A pan hides every card → clamp camera bounds and provide a persistent reset.
