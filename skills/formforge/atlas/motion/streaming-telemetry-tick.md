---
id: FF-TECH-0064
schema_version: 1
kind: technique
title: "Streaming telemetry tick"
summary: "A local tick marks a meaningful data change without shifting the tabular readout or flooding announcements."
category: motion
status: active
compatibility: "Native HTML and CSS with optional local JavaScript. Update a steady value and static dot under reduced motion."
entry_type: technique
taste_theme: "T05 — Dark Telemetry & Command Deck"
select_when:
- "Values arrive as bounded status updates."
- "The interface can describe milestones in words."
avoid_when:
- "Every incoming token would cause a pulse."
- "A numeric change is the only way to detect a failure."
parameters:
- 'Fixed: Units, digit width and semantic labels stay stable.'
- 'Variable: Use tabular numerals and one 100–160ms accent on a local change indicator.'
- 'Fallback: Update a steady value and static dot under reduced motion.'
responsive: "At 390px, place the value below its label and append milestones in one stream. At 1440px, align values in a fixed-width column and show a compact step stream beside them."
purposes: [OPERATE, INFORM]
ambition: [RESTRAINED]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: moderate
visual_complexity: moderate
interaction: "Keep the stream in a disclosure with ordinary focus and expose meaningful updates in a polite status region."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Avoid live-reading every tick and ensure stable text even during a pulse. Keep focus visible and preserve the settled state under reduced motion."
performance: "Batch data writes and animate indicator opacity without moving text."
---

# Streaming telemetry tick

## Taste Signature

A dim monospace readout holds alignment while a cool edge blinks once at a checkpoint. The adjacent
log stays calm when a long operation is running.

## Mechanism

Use a labeled `output` with `font-variant-numeric: tabular-nums`. Update only the value and a
decorative tick, and log milestones in native `details`. Use text for failures and recovery, and
gate the tick animation on motion preference.

## Failure Modes & Guardrails

- Rapid values keep pulsing → coalesce changes per meaningful threshold.
- Changing digits shift units → reserve a measured width for the maximum formatted value.
