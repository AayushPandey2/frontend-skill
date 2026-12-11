---
id: FF-TECH-0041
schema_version: 1
kind: technique
title: "Rotary dial number picker"
summary: "A tactile scroll-snap wheel focuses a numeric choice on a fixed center detent."
category: components
status: active
compatibility: "Native HTML and CSS with optional local JavaScript. Use a native select without script and remove transitions under reduced motion."
entry_type: component
taste_theme: "T02 — Industrial Hardware Instrument"
select_when:
- "The user chooses a short ordered set of rates or gains."
- "Adjacent values help predict the effect of selection."
avoid_when:
- "Free entry or a continuous value is required."
- "Keyboard selection cannot be synchronized with the wheel."
parameters:
- 'Fixed: One named detent matches the exported value.'
- 'Variable: Use 44–64px option slots, a 1px index line and at most 12% extra central scale.'
- 'Fallback: Use a native select without script and remove transitions under reduced motion.'
responsive: "At 390px, show the center and two neighboring values where they fit. At 1440px, expose up to seven adjacent ticks around the centered detent."
purposes: [OPERATE, EXPLORE]
ambition: [RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT]
technical_complexity: moderate
visual_complexity: moderate
interaction: "Support arrows, Home, End, click and touch scrolling and expose selection on the option."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Keep one visible focus ring on the listbox and preserve text contrast at outer ticks. Keep focus visible and preserve the settled state under reduced motion."
performance: "Batch distance updates in one animation frame and change scale and opacity on tick contents."
---

# Rotary dial number picker

## Taste Signature

A dark knurled slot and fixed silver index mark recall an audio instrument. Tabular numerals line up
under that mark while quieter ticks recede.

## Mechanism

Use `scroll-snap-type: x mandatory` with centered options, an accessible `role="listbox"` and
`aria-activedescendant`. Let selection follow focus for safe choices and keep the centered option
and value synchronized. See [FF-REC-0010](../../laboratory/rotary-dial-picker/RECIPE.md).

## Failure Modes & Guardrails

- Momentum selects a different value from the one announced → reconcile selection with the settled nearest tick.
- Far ticks become illegible → raise the minimum opacity and use scale for emphasis.
