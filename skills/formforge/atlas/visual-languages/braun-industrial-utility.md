---
id: FF-TECH-0103
schema_version: 1
kind: technique
title: "Industrial utility language"
summary: "Aligned chassis bays, direct labels and controlled signal accents form a practical hardware language."
category: visual-languages
status: active
compatibility: "Native HTML and CSS or local SVG. Use flat ruled groups and native controls when visual effects are unavailable."
entry_type: pattern
taste_theme: "T02 — Industrial Hardware Instrument"
select_when:
- "A control-rich product needs durable physical affordance cues."
- "Screens can reuse the same documented signal vocabulary."
avoid_when:
- "The interface would imitate a specific proprietary control layout."
- "Finishes would be used to hint at controls with no function."
parameters:
- 'Fixed: Shared labels, bay alignment and semantic status words survive every theme.'
- 'Variable: Use matte aluminum, neutral ink, tight bevels and one safety-orange accent.'
- 'Fallback: Use flat ruled groups and native controls when visual effects are unavailable.'
responsive: "At 390px, stack labeled bays, keeping each value beside its control. At 1440px, use a fixed bay grid and aligned readouts with a consistent machining seam."
purposes: [OPERATE, LEARN, INFORM]
ambition: [RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SURFACE]
technical_complexity: simple
visual_complexity: moderate
interaction: "Use real buttons, ranges and radios with clear detents, focus and reset behavior."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Pair lamps with state text and preserve focused control boundaries through every finish. Keep focus visible and preserve the settled state under reduced motion."
performance: "Reuse a small CSS token set and avoid live texture filters."
---

# Industrial utility language

## Taste Signature

Matte aluminum and small indexed marks make controls feel intentionally machined. The visual grammar
comes from functional placement and a reserved signal color.

## Mechanism

Group controls with HTML fieldsets in an 8px module grid. Use one-line chassis seams and calibrated
value labels. Adopt the discipline of classic Braun utility without reproducing any product form.

## Failure Modes & Guardrails

- Controls look like anonymous metallic decoration → label their task and give them native feedback.
- An accent stops signaling anything → reserve it for the one named state.
