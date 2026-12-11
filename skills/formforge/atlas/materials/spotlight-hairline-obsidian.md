---
id: FF-TECH-0057
schema_version: 1
kind: technique
title: "Spotlight hairline obsidian"
summary: "A restrained radial light travels only along a one-pixel obsidian card rim."
category: materials
status: active
compatibility: "Native HTML and CSS with optional local JavaScript. Use a static rim on coarse pointers, in forced colors and under reduced motion."
entry_type: technique
taste_theme: "T05 — Dark Telemetry & Command Deck"
select_when:
- "A dark group needs a pointer proximity cue."
- "A static border can already mark the boundaries."
avoid_when:
- "The light is the sole focus or hover signal."
- "Bright hotspots would compete with error badges."
parameters:
- 'Fixed: A solid neutral edge and independent focus remain visible.'
- 'Variable: Use a 1px border, a 120–220px radial radius and a hard luminance ceiling.'
- 'Fallback: Use a static rim on coarse pointers, in forced colors and under reduced motion.'
responsive: "At 390px, use a stack and a static edge for touch-first reading. At 1440px, use a two- or three-track bento with localized fine-pointer lighting."
purposes: [OPERATE, EXPLORE]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: moderate
visual_complexity: moderate
interaction: "Drive local CSS coordinates from fine-pointer movement and leave keyboard focus static."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Use an opaque focus ring with measured contrast and keep status inside the pad layer. Keep focus visible and preserve the settled state under reduced motion."
performance: "Write pointer coordinates once per frame and never measure in the same write loop."
---

# Spotlight hairline obsidian

## Taste Signature

A slate skin is pierced by a thin graphite seam. One cool highlight moves across the rim while text
and status stay still.

## Mechanism

Use an opaque padding-box fill above a border-box `radial-gradient()`. Set `--pointer-x` and
`--pointer-y` relative to the hovered card only and disable that tracking when motion is reduced.
See [FF-REC-0009](../../laboratory/spotlight-bento/RECIPE.md).

## Failure Modes & Guardrails

- A hotspot washes out a status badge → lower peak luminance and clip to the outer rim.
- Card leave leaves a stale bright point → restore the neutral border on exit.
