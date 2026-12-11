---
id: FF-TECH-0029
schema_version: 1
kind: technique
title: "Organic topographic contours"
summary: "Uneven hand-shaped contour paths suggest terrain around a quiet clay reading plane."
category: backgrounds
status: active
compatibility: "Native HTML and CSS or local SVG. Use a flat linen token in forced colors."
entry_type: technique
taste_theme: "T07 — Botanical / Organic Soft Surface"
select_when:
- "A place, route or ecology subject benefits from a terrain cue."
- "Contours can remain secondary to the real location data."
avoid_when:
- "Decorative curves could be mistaken for elevations."
- "The composition needs equally paced geometric repeats."
parameters:
- 'Fixed: Contour paths carry no geographic claims.'
- 'Variable: Five to seven SVG paths, 1px strokes, sage ink and wide irregular intervals.'
- 'Fallback: Use a flat linen token in forced colors.'
responsive: "At 390px, expose one cropped contour group at the lower corner. At 1440px, show the full terrain fan beside the reading column."
purposes: [INFORM, EXPERIENCE]
ambition: [RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SECTION, SURFACE]
technical_complexity: simple
visual_complexity: moderate
interaction: "The backdrop is decorative and never takes focus."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Use separate labeled maps for geographic information and a solid text backing. Keep focus visible and preserve the settled state under reduced motion."
performance: "Draw one inline SVG with a bounded viewBox and no generated animation."
---

# Organic topographic contours

## Taste Signature

Sage lines bend slowly around broad clay-colored spaces. Unequal intervals feel like a field tracing
rather than a dashboard grid.

## Mechanism

Place a decorative SVG with `viewBox` and a small group of hand-authored Bézier paths behind the
section. Use `vector-effect="non-scaling-stroke"` and crop the art with the frame.

## Failure Modes & Guardrails

- Paths resemble map data → confine them to a clearly ornamental margin.
- Fine paths crowd the headline → clip the SVG earlier or reduce path count.
