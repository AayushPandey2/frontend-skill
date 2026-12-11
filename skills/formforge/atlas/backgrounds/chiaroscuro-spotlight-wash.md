---
id: FF-TECH-0028
schema_version: 1
kind: technique
title: "Chiaroscuro spotlight wash"
summary: "An off-axis radial wash models gallery lighting behind a single framed subject."
category: backgrounds
status: active
compatibility: "Native HTML and CSS or local SVG. Render flat espresso behind one uncropped subject when the gradient is unavailable."
entry_type: technique
taste_theme: "T06 — Atmospheric Editorial Luxury"
select_when:
- "One photograph or object can carry the first view."
- "The photograph already has directional light."
avoid_when:
- "Two objects are meant to receive equal weight."
- "The brightest part would land under small live text."
parameters:
- 'Fixed: The focal highlight follows the object’s lighting direction.'
- 'Variable: Use a broad 40–60% dim penumbra and an espresso base.'
- 'Fallback: Render flat espresso behind one uncropped subject when the gradient is unavailable.'
responsive: "At 390px, shift the wash upward behind a 4:5 crop and put copy below. At 1440px, place the origin off-center behind a wide frame and reserve a dark type column."
purposes: [PERSUADE, EXPERIENCE]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SECTION, SURFACE]
technical_complexity: simple
visual_complexity: moderate
interaction: "The wash is inert and subject controls stay in normal flow."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Place labels on opaque dark stock and keep focus outside the bright wash. Keep focus visible and preserve the settled state under reduced motion."
performance: "Use one bounded paint layer with no blur filter or light animation."
---

# Chiaroscuro spotlight wash

## Taste Signature

A champagne glint falls into a deep brown-black field. The large unlit area gives a serif title room
to breathe.

## Mechanism

Use a pseudo-element with a multi-stop `radial-gradient(ellipse at var(--light-x) var(--light-y),
...)`. Set its center from the subject’s key light and keep the text column on a solid token.

## Failure Modes & Guardrails

- Competing highlights flatten the image → align their directions.
- The wash reads as a spotlight sticker → widen the middle stop and lower its contrast.
