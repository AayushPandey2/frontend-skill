---
id: FF-TECH-0069
schema_version: 1
kind: technique
title: "Fanned card stack spring"
summary: "A bounded spring fans a colorful stack and promotes the selected card without reordering its data."
category: motion
status: active
compatibility: "Native HTML and CSS with optional local JavaScript. Show a flat ordered strip or full list under reduced motion."
entry_type: technique
taste_theme: "T10 — Playful Kinetic Toy & Campaign"
select_when:
- "A small collectible set benefits from comparing the lead card with neighbors."
- "A direct Next and Previous route is available."
avoid_when:
- "The deck hides required controls under overlapping cards."
- "The active item must remain readable during heavy looping motion."
parameters:
- 'Fixed: Card IDs and selected index stay stable.'
- 'Variable: Use up to five cards, 6–12° fan angles and a 180–280ms sampled spring.'
- 'Fallback: Show a flat ordered strip or full list under reduced motion.'
responsive: "At 390px, use one visible card and two explicit navigation buttons. At 1440px, fan the cards inside a stable perspective stage with a reachable list view."
purposes: [EXPLORE, EXPERIENCE]
ambition: [EXPRESSIVE, EXPERIMENTAL]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: moderate
visual_complexity: rich
interaction: "Advance with buttons. Fine-pointer hover only hints at expansion and does not choose a card."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Keep only the active card’s nested controls in the stacked view’s Tab order. Keep focus visible and preserve the settled state under reduced motion."
performance: "Animate small transforms on existing wrappers and retarget smoothly on repeat input."
---

# Fanned card stack spring

## Taste Signature

Overlapping candy sleeves fan like a hand of collectible cards. One spring settles the front card
while the outer artwork stays subordinate.

## Mechanism

Use CSS `perspective` and index-derived rotations and translations. Add a short `linear()` spring
curve behind a no-preference query. If an orbital arrangement suits the material, keep it decorative
and retain the same index route.

## Failure Modes & Guardrails

- Hidden cards still receive focus → remove inactive nested targets in the stack.
- Fast cycling yields stale states → derive all transforms from the latest chosen ID.
