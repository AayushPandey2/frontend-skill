---
id: FF-TECH-0055
schema_version: 1
kind: technique
title: "Letterpress cotton cardstock"
summary: "A warm matte paper surface gives thin ink rules a shallow debossed ridge."
category: materials
status: active
compatibility: "Native HTML and CSS or local SVG. Use white stock and one solid gray rule in print or forced colors."
entry_type: technique
taste_theme: "T03 — Warm Tactile Paper & Print"
select_when:
- "Archival figures and notes need one paper role."
- "Photographed material is separated from live reading text."
avoid_when:
- "Heavy surface texture would compete with fine type."
- "The surface serves as a high-contrast operational warning."
parameters:
- 'Fixed: Body type and notes use solid paper stock.'
- 'Variable: Use warm off-white, paired 1px debossed rules and faint printed grain at margins.'
- 'Fallback: Use white stock and one solid gray rule in print or forced colors.'
responsive: "At 390px, keep one paper sheet and move notes under their figures. At 1440px, use a wide cotton margin with notes beside the plate."
purposes: [INFORM, EXPERIENCE]
ambition: [RESTRAINED]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: simple
visual_complexity: minimal
interaction: "Keep surface decoration inert and preserve native links."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Check charcoal ink on the stock token and hide grain from accessibility APIs. Keep focus visible and preserve the settled state under reduced motion."
performance: "Use a flat CSS fill and two borders with no box blur."
---

# Letterpress cotton cardstock

## Taste Signature

Warm fiber and slightly offset ink evoke cotton cardstock. The impression is shallow enough to leave
serif counters crisp.

## Mechanism

Paint the reading plane with one opaque stock token. Pair a light and dark thin border for the
notch. Add a faint local texture only around the margin if it supports the content.

## Failure Modes & Guardrails

- The page looks dirty → remove texture inside the text measure.
- The deboss is confused with a button → reserve it for dividers.
