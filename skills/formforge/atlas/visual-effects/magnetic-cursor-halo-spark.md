---
id: FF-TECH-0102
schema_version: 1
kind: technique
title: "Magnetic cursor halo spark"
summary: "A bounded candy-colored halo follows fine-pointer intent while the call-to-action target stays fixed."
category: visual-effects
status: active
compatibility: "Native HTML and CSS with optional local JavaScript. Use a static outline and instant checked feedback under reduced motion."
entry_type: technique
taste_theme: "T10 — Playful Kinetic Toy & Campaign"
select_when:
- "An expressive campaign has one focal CTA."
- "A static focus treatment already works without a pointer effect."
avoid_when:
- "The actual hit region would follow the pointer."
- "Multiple controls would compete with simultaneous halos."
parameters:
- 'Fixed: The target and focus outline never move.'
- 'Variable: Use a short 8–12px attraction radius and a tiny non-repeating spark.'
- 'Fallback: Use a static outline and instant checked feedback under reduced motion.'
responsive: "At 390px, keep the default static halo on coarse pointers and leave space around the CTA. At 1440px, allow a local fine-pointer follower over a single lead action."
purposes: [PERSUADE, EXPERIENCE]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: moderate
visual_complexity: moderate
interaction: "Track the fine pointer inside the CTA region and use native activation and stable focus for keyboard."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Do not hide essential feedback in the sparkle and keep a high-contrast static ring. Keep focus visible and preserve the settled state under reduced motion."
performance: "Move one decorative transform per frame and stop on leave, deselect or preference change."
---

# Magnetic cursor halo spark

## Taste Signature

A primary-color ring nudges toward the cursor like a small toy magnet. One brief spark reinforces
activation without moving the control.

## Mechanism

Use an inert pseudo-element or inline SVG ring with bounded transform offsets from the target
center. Batch updates with one animation frame, guard motion preference and keep a static
focus-visible state.

## Failure Modes & Guardrails

- The halo obscures the label → place it behind an opaque target face.
- The effect persists during scroll or reduced motion → reset offsets when inactive.
