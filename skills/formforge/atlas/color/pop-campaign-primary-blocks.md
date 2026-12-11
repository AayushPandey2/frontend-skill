---
id: FF-TECH-0040
schema_version: 1
kind: technique
title: "Pop campaign primary blocks"
summary: "Cobalt, coral and marigold carry three recognizable campaign panels with approved ink pairs."
category: color
status: active
compatibility: "Native HTML and CSS or local SVG. Retain chapter names and standard outlines in monochrome."
entry_type: technique
taste_theme: "T10 — Playful Kinetic Toy & Campaign"
select_when:
- "A campaign needs a different accent for three chapter roles."
- "One shared shape or type hierarchy ties the set together."
avoid_when:
- "All three colors would compete on each card."
- "A product alert uses those same accents for severity."
parameters:
- 'Fixed: Each color block has a named foreground and border pair.'
- 'Variable: Choose one dominant block and use the other colors as small support accents.'
- 'Fallback: Retain chapter names and standard outlines in monochrome.'
responsive: "At 390px, stack solid blocks with one accent visible at a time. At 1440px, tile the three chapters in unequal areas while limiting each to one main fill."
purposes: [PERSUADE, EXPERIENCE]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SURFACE]
technical_complexity: simple
visual_complexity: moderate
interaction: "Clickable blocks expose real labels and visible hover and focus states."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Check the contrast of small copy separately from the large chapter titles. Keep focus visible and preserve the settled state under reduced motion."
performance: "Use flat background tokens without blended overlays or animated gradients."
---

# Pop campaign primary blocks

## Taste Signature

Primary colors read like a small set of enamel toy pieces. A repeatable ink axis makes each block
part of the same campaign.

## Mechanism

Create three foreground and background token pairs and apply them via a chapter variant class. Keep
the shape and type scale shared and clamp accent use to the declared pair.

## Failure Modes & Guardrails

- Light text on coral misses its target → switch to the dark ink pair.
- All blocks draw equal attention → give the leading chapter more area and simplify the others.
