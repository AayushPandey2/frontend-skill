---
id: FF-TECH-0042
schema_version: 1
kind: technique
title: "Margin footnote popover"
summary: "A numbered citation opens a quiet marginal note or a small native popover as space allows."
category: components
status: active
compatibility: "Native HTML and CSS with optional local JavaScript. Keep the numbered link and an in-flow footnote without Popover support."
entry_type: component
taste_theme: "T03 — Warm Tactile Paper & Print"
select_when:
- "A note enriches a sentence without interrupting its reading order."
- "The original document has a durable footnote destination."
avoid_when:
- "A safety instruction would be hidden in a note."
- "The passage contains many consecutive footnote triggers."
parameters:
- 'Fixed: The source note has a stable fragment ID and return path.'
- 'Variable: Use a 15–24ch margin, serif note text and one ochre rule.'
- 'Fallback: Keep the numbered link and an in-flow footnote without Popover support.'
responsive: "At 390px, open the note as a viewport-bounded native popover. At 1440px, place the popover beside the citation in the page margin."
purposes: [INFORM, LEARN]
ambition: [RESTRAINED]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT]
technical_complexity: moderate
visual_complexity: moderate
interaction: "Use a labeled button for the enhancement and keep Escape and the source link reachable."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Keep the note in the reading order of its source link and return focus after dismissal. Keep focus visible and preserve the settled state under reduced motion."
performance: "Render only one open note and avoid observing layout continuously."
---

# Margin footnote popover

## Taste Signature

A small raised numeral and a warm ruled pane suggest pencil marginalia. The note uses the same serif
as the book’s captions.

## Mechanism

Keep a fragment link baseline. Enhance it with an adjacent `button popovertarget` and
`popover="auto"` content. Position against the trigger when CSS anchor positioning is supported and
otherwise use bounded viewport insets.

## Failure Modes & Guardrails

- A marginal note covers prose → place it below the trigger when the margin is too narrow.
- Readers cannot return to the sentence → keep the backreference and focus return.
