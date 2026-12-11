---
id: FF-TECH-0081
schema_version: 1
kind: technique
title: "Concierge booking atelier"
summary: "A restrained reservation flow pairs each decision with a clear date, price and booking summary."
category: product
status: active
compatibility: "Native HTML and CSS with optional local JavaScript. Use standard fieldsets and a static review screen with all terms visible."
entry_type: pattern
taste_theme: "T06 — Atmospheric Editorial Luxury"
select_when:
- "A small number of interdependent choices leads to a reservation."
- "The product can present truthful availability and fees."
avoid_when:
- "An image or transition hides required terms."
- "Users need rapid bulk selection over many availability rows."
parameters:
- 'Fixed: The complete price, date and cancellation terms stay available before confirmation.'
- 'Variable: Use a quiet serif title, generous gutters and one low-glare accent.'
- 'Fallback: Use standard fieldsets and a static review screen with all terms visible.'
responsive: "At 390px, show a short step form followed by a compact booking summary. At 1440px, pin the review summary alongside the step form without covering focus."
purposes: [OPERATE, PERSUADE]
ambition: [RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SURFACE]
technical_complexity: moderate
visual_complexity: moderate
interaction: "Use native controls and make Back, edit and Submit explicit. Return focus to a new step heading."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Associate errors with fields and announce changed availability in text. Keep focus visible and preserve the settled state under reduced motion."
performance: "Render step changes as normal flow updates and reserve media dimensions."
---

# Concierge booking atelier

## Taste Signature

A sculptural serif title and a dark photographic side plane give the booking space a measured pace.
Pricing and dates sit in a quiet, plain review area.

## Mechanism

Use fieldsets, labeled date controls and a `dl` for date, party and price details. Preserve inputs
when users edit a step and validate availability and fees before final confirmation.

## Failure Modes & Guardrails

- Prices change after review → reconcile the summary and ask for confirmation of the new total.
- A collapsed step hides errors → reopen it and link directly to the first invalid control.
