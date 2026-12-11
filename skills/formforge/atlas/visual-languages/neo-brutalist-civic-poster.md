---
id: FF-TECH-0105
schema_version: 1
kind: technique
title: "Neo-brutalist civic poster"
summary: "Exposed structure, thick ink rules and one stark accent make civic instructions immediately scannable."
category: visual-languages
status: active
compatibility: "Native HTML and CSS or local SVG. Use a monochrome poster with text hierarchy and solid focus borders."
entry_type: pattern
taste_theme: "T04 — Neo-Brutalist Kinetic Poster"
select_when:
- "A civic program needs a direct time, place or action hierarchy."
- "The content can be organized as strong verb-led blocks."
avoid_when:
- "The user must compare subtle imagery or long policy detail on the first screen."
- "A decorative stamp would imply unverified official authority."
parameters:
- 'Fixed: Primary instruction and eligibility details remain live text.'
- 'Variable: Use 2–4px ink rules, a black-and-white baseline and a single acid accent.'
- 'Fallback: Use a monochrome poster with text hierarchy and solid focus borders.'
responsive: "At 390px, stack label, headline and action without decorative repositioning. At 1440px, expose an asymmetric seam and keep the action aligned to the main content edge."
purposes: [PERSUADE, INFORM, OPERATE]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SURFACE]
technical_complexity: simple
visual_complexity: moderate
interaction: "Use direct buttons or links and instant pressed-state feedback."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Retain visible focus and never rely on inverse color to communicate status alone. Keep focus visible and preserve the settled state under reduced motion."
performance: "Use native Grid, flat CSS fills and hard offsets without expensive filters."
---

# Neo-brutalist civic poster

## Taste Signature

Black ink and an acid block recall an unexpectedly direct street notice. Raw lines reveal the
structure that the words already imply.

## Mechanism

Use semantic section headings in Grid and share one 2px seam token. Reserve the acid block for the
most important action or deadline and keep legal context in ordinary reading order.

## Failure Modes & Guardrails

- Visual volume buries the instruction → remove all competing stamps above the fold.
- A hard offset covers focus → leave a separate outline and perimeter.
