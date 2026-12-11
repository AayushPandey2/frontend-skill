---
id: FF-TECH-0106
schema_version: 1
kind: technique
title: "Precision dark telemetry"
summary: "Low-glare slate, hairline boundaries and tabular readouts emphasize current operational meaning."
category: visual-languages
status: active
compatibility: "Native HTML and CSS or local SVG. Use solid outlines and label states in monochrome and forced colors."
entry_type: pattern
taste_theme: "T05 — Dark Telemetry & Command Deck"
select_when:
- "Users triage data, alerts or tool progress for extended stretches."
- "The product can distinguish durable outcomes from transient logs."
avoid_when:
- "Decorative gradients would share the alert palette."
- "Continuous live updates would steal focus or trigger endless announcements."
parameters:
- 'Fixed: Counts, status words and the next action have explicit meanings.'
- 'Variable: Use 1px neutral separators, tabular mono figures and one cool focus accent.'
- 'Fallback: Use solid outlines and label states in monochrome and forced colors.'
responsive: "At 390px, stack readouts by task and move detail logs into disclosures. At 1440px, align metrics and scopes in compact adjacent columns with visible reading order."
purposes: [OPERATE, INFORM]
ambition: [RESTRAINED]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SURFACE]
technical_complexity: simple
visual_complexity: moderate
interaction: "Use keyboard-native lists and disclosures and keep status updates out of the focus order."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Measure subtle text against slate and announce milestone changes instead of each log row. Keep focus visible and preserve the settled state under reduced motion."
performance: "Update only changed readout content and leave the surface still."
---

# Precision dark telemetry

## Taste Signature

Hairline boundaries and cool monospace numbers keep the command deck calm. Alert color is treated as
data and stays off decorative chrome.

## Mechanism

Use an opaque semantic palette, CSS Grid for readouts and native `details` for bounded step history.
Keep one feedback control stable across transitions and render tool output as text. For agent-style
workflows, group tool steps by outcome and keep a compact feedback control in place. Update its
label to confirm feedback without revealing sensitive tool arguments.

## Failure Modes & Guardrails

- Every update appears urgent → reserve strong cues for action-required changes.
- A bright focus rim resembles an alert → give focus a distinct shape and token.
