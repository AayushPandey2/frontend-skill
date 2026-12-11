---
id: FF-TECH-0085
schema_version: 1
kind: technique
title: "Guided interactive playground"
summary: "Preset pills and an immediate preview invite experimentation with a direct reset path."
category: product
status: active
compatibility: "Native HTML and CSS with optional local JavaScript. Keep the instant preview and reset while disabling motion effects."
entry_type: pattern
taste_theme: "T10 — Playful Kinetic Toy & Campaign"
select_when:
- "A new feature is easier to learn through a safe local experiment."
- "Two or three preset examples cover meaningful choices."
avoid_when:
- "The preview can trigger real transactions or erase production data."
- "A novelty animation delays access to the actual controls."
parameters:
- 'Fixed: The playground uses safe sample state and has a clearly named Reset.'
- 'Variable: Use bright preset pills, one short feedback animation and a stable result frame.'
- 'Fallback: Keep the instant preview and reset while disabling motion effects.'
responsive: "At 390px, put presets above the result and keep Reset within the same flow. At 1440px, use a two-track controls-and-preview layout with a stable result area."
purposes: [LEARN, EXPLORE, EXPERIENCE]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SURFACE]
technical_complexity: moderate
visual_complexity: moderate
interaction: "Use native radios or buttons, update the preview from one state value and provide undo or reset."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Expose changes in labeled text and avoid announcing each decorative animation. Keep focus visible and preserve the settled state under reduced motion."
performance: "Update scoped DOM only and animate decorative preview layers when permitted."
---

# Guided interactive playground

## Taste Signature

Bright toy-like preset shapes contrast with a steady preview frame. One short cue confirms actual
learning feedback.

## Mechanism

Use a fieldset of presets and update a marked preview region from local state. Keep reset separate
from any account setting and render the static result by default.

## Failure Modes & Guardrails

- The animation becomes the lesson → display a short textual explanation beside the output.
- Reset leaves a stale example selected → derive both the preview and controls from the restored state.
