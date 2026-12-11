---
id: FF-TECH-0088
schema_version: 1
kind: technique
title: "Micro-caps telemetry labels"
summary: "Tracked monospace metadata sits above crisp tabular values in a dark telemetry system."
category: typography
status: active
compatibility: "Native HTML and CSS or local SVG. Use sentence-case labels and larger line boxes when wrapping or zoom requires it."
entry_type: technique
taste_theme: "T05 — Dark Telemetry & Command Deck"
select_when:
- "Short field names accompany scannable dynamic values."
- "The layout can expand when readers enlarge text."
avoid_when:
- "Long translations must remain uppercase on a single line."
- "The labels carry instructions that need body-text size."
parameters:
- 'Fixed: Each value has its unit and a visible label in reading order.'
- 'Variable: Use .75rem uppercase label text, .06em tracking and 1rem values.'
- 'Fallback: Use sentence-case labels and larger line boxes when wrapping or zoom requires it.'
responsive: "At 390px, stack each label and value with a row separator. At 1440px, align labels across several readout columns above fixed-width values."
purposes: [OPERATE, INFORM]
ambition: [RESTRAINED]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: simple
visual_complexity: minimal
interaction: "Keep metadata selectable and pair named controls with labels."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Require AA contrast for small label text and preserve spacing overrides and focus visibility. Keep focus visible and preserve the settled state under reduced motion."
performance: "Avoid font-axis animation and reserve numeric column widths."
---

# Micro-caps telemetry labels

## Taste Signature

Pale tracked labels read like instrument legends over obsidian. Larger sans values carry the first
read and keep the small mono text secondary.

## Mechanism

Set case and tracking with CSS, not altered DOM text. Use `dt` and `dd` or column headers as
appropriate and let lines wrap without clipping at 200% zoom.

## Failure Modes & Guardrails

- Micro-caps become indistinct on a smaller screen → raise the size or remove tracking.
- Changing labels shift the value alignment → let the label wrap without moving its value column.
