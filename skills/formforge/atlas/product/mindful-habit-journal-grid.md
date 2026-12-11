---
id: FF-TECH-0082
schema_version: 1
kind: technique
title: "Mindful habit journal grid"
summary: "A warm weekly journal records habits through gentle fills, readable labels and non-punitive summaries."
category: product
status: active
compatibility: "Native HTML and CSS or local SVG. Use plain checkboxes and visible words with no fill in forced colors."
entry_type: pattern
taste_theme: "T07 — Botanical / Organic Soft Surface"
select_when:
- "Users review their own small set of recurring habits."
- "Missing data should be distinguishable from a deliberate rest day."
avoid_when:
- "The interface rewards shame-based streak pressure."
- "Color alone would represent completion."
parameters:
- 'Fixed: The date, action and saved state are always available together.'
- 'Variable: Use sage for noted, clay for rest and a neutral unrecorded state.'
- 'Fallback: Use plain checkboxes and visible words with no fill in forced colors.'
responsive: "At 390px, show days as stacked groups with readable touch targets. At 1440px, use a seven-day Grid or table with stable labels and concise weekly totals."
purposes: [OPERATE, INFORM, EXPERIENCE]
ambition: [RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SURFACE]
technical_complexity: simple
visual_complexity: moderate
interaction: "Use labeled checkboxes or a small native state selector. Keep undo available for accidental edits."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Expose rest, recorded and unrecorded through words or marks and respect motion preferences. Keep focus visible and preserve the settled state under reduced motion."
performance: "Update a single entry and derive weekly totals once from saved values."
---

# Mindful habit journal grid

## Taste Signature

Linen and soft ceramic fills give the journal the calm of a field notebook. Gentle spacing makes
rest days feel as deliberate as completed entries.

## Mechanism

Use a table with scoped day and habit headers for the grid view and provide the same data in a
narrow grouped form. Label every control with habit and date and keep weekly totals visible.

## Failure Modes & Guardrails

- An empty cell looks like failure → mark it unrecorded and explain its meaning.
- A weekly summary blocks direct editing → keep the control in the day group.
