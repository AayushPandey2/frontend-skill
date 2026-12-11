---
id: FF-TECH-0044
schema_version: 1
kind: technique
title: "Curated lookbook drawer"
summary: "A slow-opening editorial sheet reveals specifications beside a generous image and serif index."
category: components
status: active
compatibility: "Native HTML and CSS with optional local JavaScript. Open the complete sheet instantly under reduced motion or link to details without script."
entry_type: component
taste_theme: "T06 — Atmospheric Editorial Luxury"
select_when:
- "A collection item needs detailed specifications without leaving its index."
- "The reader can orient from one representative portrait."
avoid_when:
- "Users compare many items simultaneously."
- "A drawer would hide critical price or eligibility details."
parameters:
- 'Fixed: The index item, detail heading and close control retain stable names.'
- 'Variable: Use a 26–34rem sheet, 24–48px gutters and a 280–380ms entry.'
- 'Fallback: Open the complete sheet instantly under reduced motion or link to details without script.'
responsive: "At 390px, use a full-width sheet with a scrolling body and clear top close button. At 1440px, pin the sheet to one side and keep a visible margin beside the artwork."
purposes: [PERSUADE, EXPLORE, INFORM]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT]
technical_complexity: moderate
visual_complexity: moderate
interaction: "Open a named dialog, close from its button or Escape and return focus to the opener."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Keep focus inside the modal and let keyboard users scroll the details body. Keep focus visible and preserve the settled state under reduced motion."
performance: "Animate the sheet with transform and opacity and reserve image aspect ratios."
---

# Curated lookbook drawer

## Taste Signature

A serif folio, dark chocolate backdrop and generous margin give the sheet a gallery-catalog pace.
One large image leads the reading.

## Mechanism

Use `dialog.showModal()`, `aria-labelledby` and a close button. Animate one bounded sheet only when
motion is allowed. Use a regular detail link when scripting is absent.

## Failure Modes & Guardrails

- The close button scrolls out of sight → keep the heading and control on a sticky opaque rail.
- Details open from stale selection → bind the opener to a stable item ID.
