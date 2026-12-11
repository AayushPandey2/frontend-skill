---
id: FF-TECH-0032
schema_version: 1
kind: technique
title: "Confetti geometric stage"
summary: "An irregular pattern of candy-colored circles and wedges surrounds opaque content islands."
category: backgrounds
status: active
compatibility: "Native HTML and CSS or local SVG. Keep the islands and frame on a single flat field in forced colors."
entry_type: technique
taste_theme: "T10 — Playful Kinetic Toy & Campaign"
select_when:
- "A launch or playful demo has one dominant action."
- "Brand marks tolerate a small repeating motif family."
avoid_when:
- "The same tiles would surround many competing calls to action."
- "The design needs live text on the pattern itself."
parameters:
- 'Fixed: Each island keeps its opaque base and margin.'
- 'Variable: Use three primitive shapes in a 96px tile with at least a 24px quiet edge.'
- 'Fallback: Keep the islands and frame on a single flat field in forced colors.'
responsive: "At 390px, show one cropped motif cluster and stack the islands. At 1440px, repeat the tile around a centered content group with a quiet gutter."
purposes: [PERSUADE, EXPERIENCE]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SECTION, SURFACE]
technical_complexity: simple
visual_complexity: moderate
interaction: "Decorative tiles accept no input or focus."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Keep type and focus entirely on the solid islands. Keep focus visible and preserve the settled state under reduced motion."
performance: "Reuse one static SVG tile and avoid animated background position."
---

# Confetti geometric stage

## Taste Signature

Coral wedges and cobalt dots feel like pieces from a compact toy set. Their uneven rhythm stays
outside a plain action zone.

## Mechanism

Use CSS gradients or one local SVG pattern clipped to the stage. Put content in a Grid item with an
opaque fill and set a mask or inset border to reserve its quiet margin.

## Failure Modes & Guardrails

- The tiles form stripes → rotate or offset every second motif row.
- The primary action loses contrast → make the whole focus perimeter solid.
