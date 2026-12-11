---
id: FF-TECH-0035
schema_version: 1
kind: technique
title: "Acid contrast duotone"
summary: "A pure ink-and-paper structure reserves one electrified block for the primary message."
category: color
status: active
compatibility: "Native HTML and CSS or local SVG. Use Canvas, CanvasText and Highlight in forced colors."
entry_type: technique
taste_theme: "T04 — Neo-Brutalist Kinetic Poster"
select_when:
- "A poster contains one primary instruction or deadline."
- "Heavy rules and large display text fit the content."
avoid_when:
- "Acid would be reused as three unrelated statuses."
- "A pale logo must sit on the acid field."
parameters:
- 'Fixed: The acid block always uses tested ink text.'
- 'Variable: Use black, white and a single electric lime or yellow.'
- 'Fallback: Use Canvas, CanvasText and Highlight in forced colors.'
responsive: "At 390px, place one acid block after the headline and before the detail. At 1440px, let the acid field occupy one asymmetric grid track."
purposes: [PERSUADE, INFORM]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SURFACE]
technical_complexity: simple
visual_complexity: moderate
interaction: "Links use underlines and buttons keep outlines on both neighboring fills."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Use explicit error wording when the acid accent is decorative. Keep focus visible and preserve the settled state under reduced motion."
performance: "Use flat fill tokens and borders with no blend or filter layers."
---

# Acid contrast duotone

## Taste Signature

White stock and hard black structure make the one acid panel look cut from a billboard. Thick rules
keep the composition direct and physical.

## Mechanism

Set foreground and background together on the acid utility class. Use `border: 2px solid
currentColor` on key control edges and verify focus across both acid and paper.

## Failure Modes & Guardrails

- Accent leaks into every section → reserve it for the leading instruction.
- An inverse control disappears on ink → swap to a verified outline token.
