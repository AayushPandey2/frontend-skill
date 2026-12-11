---
id: FF-TECH-0077
schema_version: 1
kind: technique
title: "Interactive sticker collectible"
summary: "A playful vector sticker moves among named slots with a visible reset and keyboard reorder."
category: objects
status: active
compatibility: "Native HTML and CSS with optional local JavaScript. Use instant placement and buttons for order, including when motion is reduced."
entry_type: pattern
taste_theme: "T10 — Playful Kinetic Toy & Campaign"
select_when:
- "Slots have a meaningful order and can receive a decal."
- "Pointer play can be offered alongside accessible placement controls."
avoid_when:
- "Dragging is the only way to place or undo an item."
- "Positions have lasting consequences without confirmation or undo."
parameters:
- 'Fixed: Sticker identity and destination are described in text.'
- 'Variable: Use bold die-cut art, bounded slots and a short optional settle effect.'
- 'Fallback: Use instant placement and buttons for order, including when motion is reduced.'
responsive: "At 390px, use a vertical slot list with Move up and Move down buttons. At 1440px, show a bounded board and keep the same order controls below it."
purposes: [EXPLORE, EXPERIENCE]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT]
technical_complexity: moderate
visual_complexity: moderate
interaction: "Allow optional drag with cancellation and keep tap or button placement, keyboard reorder and Reset."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Announce the new slot, preserve focus on the item and provide non-drag access. Keep focus visible and preserve the settled state under reduced motion."
performance: "Transform one dragged sticker and commit document order only on drop."
---

# Interactive sticker collectible

## Taste Signature

A bright enamel sticker looks like a removable toy piece. Plain slot labels keep the game legible
when the board is still.

## Mechanism

Place an original SVG inside each labeled item. Use button-based reorder as the baseline and enhance
with pointer capture. Update the DOM order and a short status on successful placement.

## Failure Modes & Guardrails

- The sticker escapes and cannot be reached → clamp positions to named slots.
- An action loses focus after reorder → restore it by stable sticker ID.
