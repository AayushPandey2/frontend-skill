---
id: FF-TECH-0078
schema_version: 1
kind: technique
title: "Hardware patchbay configurator"
summary: "A machined workbench pairs tactile labeled controls and route leaders with an exact live readout."
category: product
status: active
compatibility: "Native HTML and CSS with optional local JavaScript. Use a labeled native form, text connection summary and instant feedback under reduced motion."
entry_type: pattern
taste_theme: "T02 — Industrial Hardware Instrument"
select_when:
- "Users adjust a few related parameters before applying them."
- "A connection diagram clarifies the result of a setting."
avoid_when:
- "Controls would mimic knobs without exposing units and bounds."
- "Live output changes would commit dangerous settings immediately."
parameters:
- 'Fixed: Draft and applied state stay distinct and displayed units match the model.'
- 'Variable: Use neutral hardware bays, 1px leaders and fixed-width value readouts.'
- 'Fallback: Use a labeled native form, text connection summary and instant feedback under reduced motion.'
responsive: "At 390px, group controls above the current-value readout and put route details below. At 1440px, place bays next to a fixed diagnostic readout and match labels to wireframe leaders."
purposes: [OPERATE, LEARN, EXPLORE]
ambition: [RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SURFACE]
technical_complexity: moderate
visual_complexity: moderate
interaction: "Use labeled radios, switches or numeric inputs and let users preview, apply and reset explicitly."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Keep every knob operable from the keyboard and provide text for connection and error states. Keep focus visible and preserve the settled state under reduced motion."
performance: "Update only affected readouts and draw static CSS or SVG leaders from stable positions."
---

# Hardware patchbay configurator

## Taste Signature

Separate aluminum bays feel like equipment modules. Angled leader lines connect labeled controls to
a dark instrument readout.

## Mechanism

Use fieldsets and legends to group each adjustment. Add a labeled `output` and optional SVG wiring
behind native controls. Preserve a single source of truth for draft and saved settings. Use a
compact matrix of metallic readout nodes when several settings share the same output. Highlight the
node with a brief localized rim cue or an instant outline when motion is reduced. See
[FF-STUDY-0034](../../observatory/case-studies/objects/tactile-instrument-ui.md).

## Failure Modes & Guardrails

- A control changes the output before Apply and looks committed → label the preview and keep a visible applied value.
- A wiring view is unreadable when narrow → replace leaders with a short keyed list.
