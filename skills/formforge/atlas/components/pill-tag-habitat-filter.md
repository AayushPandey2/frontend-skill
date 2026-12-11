---
id: FF-TECH-0045
schema_version: 1
kind: technique
title: "Pill tag habitat filter"
summary: "An earthy multi-select pill row filters habitats with clear pressed states and an empty result path."
category: components
status: active
compatibility: "Use native form controls and CSS. Use native checkbox labels and plain visible checks in forced colors."
entry_type: component
taste_theme: "T07 — Botanical / Organic Soft Surface"
select_when:
- "Several habitat traits can be selected together."
- "The result count changes immediately and categories have short names."
avoid_when:
- "Users need one exclusive choice."
- "Each tag opens a destination instead of changing the current view."
parameters:
- 'Fixed: Each choice keeps a label and selected state with a visible count.'
- 'Variable: Use sage and clay backing tokens, compact rounded pills and an optional check mark.'
- 'Fallback: Use native checkbox labels and plain visible checks in forced colors.'
responsive: "At 390px, wrap the chips into rows above the result list and keep Clear visible. At 1440px, align the chips beside a persistent result count with space to wrap."
purposes: [EXPLORE, OPERATE]
ambition: [RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT]
technical_complexity: simple
visual_complexity: moderate
interaction: "Toggle with native checkbox controls or `aria-pressed` buttons and keep focus on the pressed chip."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Expose selection with a check and text and announce the result count after a meaningful update. Keep focus visible and preserve the settled state under reduced motion."
performance: "Replace a result fragment once per change and skip animated list reflow."
---

# Pill tag habitat filter

## Taste Signature

The tags resemble soft clay field labels on linen. Their check marks stay dark and legible against
sage when selected.

## Mechanism

Use `fieldset` and labeled checkboxes with CSS pill styles. Keep a clear action and a
`role="status"` result count. Define AND or OR behavior before changing the results.

## Failure Modes & Guardrails

- A selected chip looks merely hovered → add a visible check and strong border.
- Zero results become a dead end → keep the active filters and offer Clear.
