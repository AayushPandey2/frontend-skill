---
id: FF-TECH-0076
schema_version: 1
kind: technique
title: "Floating glass preview card"
summary: "A viewport-clamped glass preview shows supplemental media beside an inline editorial link."
category: objects
status: active
compatibility: "Native HTML and CSS with optional local JavaScript. Anchor the card without pointer tracking under reduced motion and let touch users follow the link."
entry_type: pattern
taste_theme: "T09 — Spatial Glass & Optical Refraction"
select_when:
- "The link leads to a durable destination with the same media."
- "The preview contains useful context without required actions."
avoid_when:
- "A preview would carry the only copy of key information."
- "Screens are too short to avoid covering the trigger or focus."
parameters:
- 'Fixed: The original link and its destination remain available.'
- 'Variable: Use a 12px viewport inset, one small frost layer and a short no-preference fade.'
- 'Fallback: Anchor the card without pointer tracking under reduced motion and let touch users follow the link.'
responsive: "At 390px, fit a small card within the viewport and route touch to the image destination. At 1440px, follow fine-pointer horizontal movement and anchor to the link for focus."
purposes: [INFORM, EXPLORE]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT]
technical_complexity: moderate
visual_complexity: moderate
interaction: "Support hover and focus, Escape to dismiss and pointer entry into the preview without closing it."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Keep the preview supplemental and keyboard focus on the link, with unobscured text and ring. Keep focus visible and preserve the settled state under reduced motion."
performance: "Read placement geometry once per frame and update only the bounded overlay."
---

# Floating glass preview card

## Taste Signature

A cool rim and thin glass edge float over live editorial type. The actual image sits on an opaque
interior so the gloss remains marginal.

## Mechanism

Keep a real fragment or URL link. Position a supplemental card using a trigger rect or fine-pointer
coordinates and clamp both axes to the viewport. Allow entry from the link to the card and dismiss
on Escape. See [FF-REC-0011](../../laboratory/cursor-media-link/RECIPE.md).

## Failure Modes & Guardrails

- The preview moves away as the pointer approaches → freeze its placement during the crossing.
- A card clips near a bottom edge → flip it above the anchor and clamp again.
