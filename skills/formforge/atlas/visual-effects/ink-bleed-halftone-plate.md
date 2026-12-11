---
id: FF-TECH-0096
schema_version: 1
kind: technique
title: "Ink-bleed halftone plate"
summary: "A fine dot screen on decorative image margins evokes absorbent print stock without degrading captions."
category: visual-effects
status: active
compatibility: "Native HTML and CSS or local SVG. Show the untinted original in forced colors, print where texture breaks, or when masks fail."
entry_type: technique
taste_theme: "T03 — Warm Tactile Paper & Print"
select_when:
- "An archival illustration suits a printed texture."
- "The main subject and annotations survive without the dot layer."
avoid_when:
- "The figure contains tiny evidence or measurements."
- "Reproduction is expected to be photographically faithful."
parameters:
- 'Fixed: Captions and data stay outside the treated image margin.'
- 'Variable: Use a restrained 3–5px pitch and faint ink alpha on warm stock.'
- 'Fallback: Show the untinted original in forced colors, print where texture breaks, or when masks fail.'
responsive: "At 390px, restrict halftone to a thin edge band. At 1440px, include a broader dot screen along one low-detail plate edge."
purposes: [INFORM, EXPERIENCE]
ambition: [RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: simple
visual_complexity: moderate
interaction: "The print effect is inert and does not affect figure links."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Use readable captions on opaque stock and retain original alt text. Keep focus visible and preserve the settled state under reduced motion."
performance: "Paint one static radial tile and avoid per-pixel processing."
---

# Ink-bleed halftone plate

## Taste Signature

Fine charcoal dots look like ink feathering into slightly rough paper. The open image center keeps
the subject as sharp as a printed plate.

## Mechanism

Tile `radial-gradient()` or a tiny SVG dot pattern in a pseudo-element. Limit it to an image margin
with a CSS mask or a bounded box and leave annotations in HTML.

## Failure Modes & Guardrails

- Dots merge into a solid strip → lower alpha or widen pitch.
- The original subject loses contrast → restrict the texture to the framing margin.
