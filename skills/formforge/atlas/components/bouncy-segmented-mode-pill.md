---
id: FF-TECH-0048
schema_version: 1
kind: technique
title: "Bouncy segmented mode pill"
summary: "A spring indicator moves between bright mode options while their labels and hit areas stay still."
category: components
status: active
compatibility: "Native HTML and CSS or local SVG. Snap the indicator instantly and show the selected border in forced colors."
entry_type: component
taste_theme: "T10 — Playful Kinetic Toy & Campaign"
select_when:
- "Two to four exclusive modes affect the same local preview."
- "The active icon can change without redefining the label."
avoid_when:
- "Choice commits a destructive action immediately."
- "Options require variable-width animated hit areas."
parameters:
- 'Fixed: The selected radio and visible indicator move together.'
- 'Variable: Use equal segments, an overshoot below 8% and 160–240ms settling.'
- 'Fallback: Snap the indicator instantly and show the selected border in forced colors.'
responsive: "At 390px, use a full-width pill and stack the controls if labels wrap twice. At 1440px, use equal bounded segments and keep the preview separate."
purposes: [OPERATE, EXPLORE, EXPERIENCE]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT]
technical_complexity: moderate
visual_complexity: moderate
interaction: "Use native radios with arrow navigation and labeled click targets."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Keep focus visible independently of the indicator and assign a non-color selected cue. Keep focus visible and preserve the settled state under reduced motion."
performance: "Transform an absolute indicator and crossfade decorative icons only."
---

# Bouncy segmented mode pill

## Taste Signature

Candy-colored insets and one bouncing indicator read like a toy switch. A tight capsule keeps the
effect contained to the mode row.

## Mechanism

Use a labeled radio group in Grid and set a track index custom property from the checked radio.
Translate the indicator with a `linear()` timing curve under no-preference. Keep a standard easing
fallback.

## Failure Modes & Guardrails

- The spring crosses the label edge → lower overshoot and clip the indicator layer only.
- Selection and preview diverge → derive both from the same checked radio.
