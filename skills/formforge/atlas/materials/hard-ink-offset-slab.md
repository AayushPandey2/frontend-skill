---
id: FF-TECH-0056
schema_version: 1
kind: technique
title: "Hard ink offset slab"
summary: "A hard offset shadow makes an acid slab appear printed and collapse instantly on press."
category: materials
status: active
compatibility: "Native HTML and CSS or local SVG. Remove the shadow and preserve a strong solid border in forced colors."
entry_type: technique
taste_theme: "T04 — Neo-Brutalist Kinetic Poster"
select_when:
- "A poster-inspired action needs a large tactile state change."
- "The composition can reserve room for a stable offset."
avoid_when:
- "Dense adjoining controls would overlap the shadows."
- "The material is expected to feel soft or elevated."
parameters:
- 'Fixed: Keep a full-size hit target and a distinct focus outline.'
- 'Variable: Use a 4px × 4px shadow with zero blur and spread over an acid fill.'
- 'Fallback: Remove the shadow and preserve a strong solid border in forced colors.'
responsive: "At 390px, leave a 6px perimeter for the collapsed shadow to clear neighboring items. At 1440px, align the offsets along one intentionally exposed slab edge."
purposes: [PERSUADE, OPERATE, EXPERIENCE]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: simple
visual_complexity: moderate
interaction: "Use a native button and flatten only its decorative face on press."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Keep the focus ring clear of the hard offset and avoid conveying state by shadow alone. Keep focus visible and preserve the settled state under reduced motion."
performance: "Change shadow discretely and skip per-frame layout and blur."
---

# Hard ink offset slab

## Taste Signature

A heavy ink block is visible under a bright slab. Press leaves a flat stamp rather than a floating
soft shadow.

## Mechanism

Apply `box-shadow: 4px 4px 0 var(--ink)` to a face inside the target and switch it to `0 0` in
`:active`. Use a pressed text or fill cue as well.

## Failure Modes & Guardrails

- The ink touches another target → add clear perimeter spacing.
- Focus disappears against ink → draw the ring outside the shadow on a paired backdrop.
