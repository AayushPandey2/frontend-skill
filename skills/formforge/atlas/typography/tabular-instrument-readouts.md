---
id: FF-TECH-0086
schema_version: 1
kind: technique
title: "Tabular instrument readouts"
summary: "Fixed-width figures, a slashed zero and aligned units make live instrument readings easy to compare."
category: typography
status: active
compatibility: "Native HTML and CSS or local SVG. Use a verified monospace fallback and wrap long translated labels."
entry_type: technique
taste_theme: "T02 — Industrial Hardware Instrument"
select_when:
- "Changing values share a documented unit and precision."
- "Operators compare nearby digits or transcribe a reading."
avoid_when:
- "The chosen font lacks a usable zero or tabular figures."
- "Unit abbreviations are unclear without context."
parameters:
- 'Fixed: The unit and sign remain part of the accessible reading.'
- 'Variable: Use `tabular-nums slashed-zero`, fixed precision and a measured width in ch.'
- 'Fallback: Use a verified monospace fallback and wrap long translated labels.'
responsive: "At 390px, put units beside each value and wrap the label above. At 1440px, align value columns and place units on a shared label rail."
purposes: [OPERATE, INFORM, LEARN]
ambition: [RESTRAINED]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: simple
visual_complexity: minimal
interaction: "Allow selection and copying of readings and announce only significant updates."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Use a readable size and stable contrast through every value state. Keep focus visible and preserve the settled state under reduced motion."
performance: "Reserve the longest formatted value and change text only."
---

# Tabular instrument readouts

## Taste Signature

Numerals sit in an anodized readout like a calibrated gauge. A slashed zero and measured sign slot
keep the strip purposeful.

## Mechanism

Use `output` or table cells with `font-variant-numeric: tabular-nums slashed-zero`. Reserve width
using the longest localized signed value and pair it with a visible unit label.

## Failure Modes & Guardrails

- Missing OpenType features make digits jitter → fall back to a tested monospace face.
- A value clips at max precision → widen the slot or format to a justified precision.
