---
id: FF-TECH-0036
schema_version: 1
kind: technique
title: "Nocturne and champagne palette"
summary: "Alabaster typography and champagne hairlines organize deep espresso or obsidian."
category: color
status: active
compatibility: "Native HTML and CSS or local SVG. Use a single dark base with a solid light border when the treatment cannot render."
entry_type: technique
taste_theme: "T06 — Atmospheric Editorial Luxury"
select_when:
- "An editorial gallery uses dark photography and sculptural type."
- "The surface needs one quiet divider accent."
avoid_when:
- "Foil-like highlights would compete with a bright subject."
- "Operational warnings rely on the same gold hue."
parameters:
- 'Fixed: Alabaster type remains paired with a stable dark panel.'
- 'Variable: Use espresso for the frame, charcoal for the inset and champagne for one thin rule.'
- 'Fallback: Use a single dark base with a solid light border when the treatment cannot render.'
responsive: "At 390px, stack content on the frame color and keep one rule above details. At 1440px, use the inset only as a separate gallery plane."
purposes: [PERSUADE, EXPERIENCE]
ambition: [RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SURFACE]
technical_complexity: simple
visual_complexity: moderate
interaction: "Primary actions use solid fill or an underline and keep visible focus."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Check delicate labels at their rendered weight and avoid low-contrast metallic text. Keep focus visible and preserve the settled state under reduced motion."
performance: "Use opaque CSS color tokens and a single border per section."
---

# Nocturne and champagne palette

## Taste Signature

Warm light catches the edges of a near-black gallery wall. Champagne is a single printed rule while
chalk tones carry the reading.

## Mechanism

Declare `--nocturne`, `--inset`, `--alabaster` and `--rule`. Keep the accent on the border or a
short label with a measured foreground and a fixed backing.

## Failure Modes & Guardrails

- Gold makes secondary text glow louder than the subject → return captions to alabaster.
- Dark tones merge under glare → raise the inset lightness and keep its border.
