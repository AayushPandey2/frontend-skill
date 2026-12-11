---
id: FF-TECH-0080
schema_version: 1
kind: technique
title: "Raw changelog issue ledger"
summary: "A blunt chronological ledger exposes dates, issue titles and bold status stamps with minimal chrome."
category: product
status: active
compatibility: "Native HTML and CSS or local SVG. Use plain date headings and stamped status words in forced colors."
entry_type: pattern
taste_theme: "T04 — Neo-Brutalist Kinetic Poster"
select_when:
- "The workflow is chronological and needs fast scanning."
- "Issue state words are short and distinct."
avoid_when:
- "A timeline would bury active work requiring triage by priority."
- "Status changes need more detail than a simple stamp."
parameters:
- 'Fixed: Dates and issue links remain visible and source-ordered.'
- 'Variable: Use thick ink dividers, one acid state stamp and direct item titles.'
- 'Fallback: Use plain date headings and stamped status words in forced colors.'
responsive: "At 390px, stack status and date next to each title in compact rows. At 1440px, use a fixed date track and align status stamps to the edge."
purposes: [OPERATE, INFORM]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SURFACE]
technical_complexity: simple
visual_complexity: moderate
interaction: "Use date headings, real links and optional native status filters."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Keep state words visible and pair every stamp with an independently visible focus cue. Keep focus visible and preserve the settled state under reduced motion."
performance: "Use static rows and update only the result list when filtering."
---

# Raw changelog issue ledger

## Taste Signature

A black date rail and square stamps feel like a public works noticeboard. Bright acid calls
attention to the current state only.

## Mechanism

Use ordered sections with `time datetime` and short linked titles. Split each row with Grid and a
hard 2px rule. Keep pagination or filter counts explicit for long lists.

## Failure Modes & Guardrails

- The ledger looks like one giant notification → reserve accent for the highest priority state.
- Dates wrap away from entries → keep each date with its row or section heading.
