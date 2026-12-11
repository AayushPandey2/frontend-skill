---
id: FF-TECH-0108
schema_version: 1
kind: technique
title: "Tactile botanical studio"
summary: "Clay and linen surfaces, organic framing and humanist type establish a calm botanical studio system."
category: visual-languages
status: active
compatibility: "Native HTML and CSS or local SVG. Use matte flat fills and complete rectangular imagery without masks or motion."
entry_type: pattern
taste_theme: "T07 — Botanical / Organic Soft Surface"
select_when:
- "A natural material or wellbeing subject benefits from approachable context."
- "Photography and forms tolerate soft asymmetric crops."
avoid_when:
- "Clinical precision or urgent operational alerts set the tone."
- "Organic masks would hide important object parts."
parameters:
- 'Fixed: An earthy palette keeps stable ink and state cues on every surface.'
- 'Variable: Use clay, sage and linen, one gently asymmetric crop and open humanist type.'
- 'Fallback: Use matte flat fills and complete rectangular imagery without masks or motion.'
responsive: "At 390px, stack reading islands and drop edge crops that conceal the subject. At 1440px, use a quiet staggered mosaic with matched caption baselines."
purposes: [INFORM, EXPERIENCE, PERSUADE]
ambition: [RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SURFACE]
technical_complexity: simple
visual_complexity: moderate
interaction: "Controls remain native with named states and user-paced feedback."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Keep selected and error states detectable without hue and text on opaque stock. Keep focus visible and preserve the settled state under reduced motion."
performance: "Prefer static CSS and SVG shapes and avoid per-frame filtering."
---

# Tactile botanical studio

## Taste Signature

Soft clay transitions and uncoated linen suggest handled objects rather than synthetic cards.
Humanist type and quiet pale margins keep the pace human.

## Mechanism

Define opaque paper and ink tokens and use semantic figures in a small Grid mosaic. Use CSS
`border-radius` or a supplemental SVG mask on decoration, leaving informative crops intact.

## Failure Modes & Guardrails

- Earthy colors become too similar → assign a contrast-safe ink and add structure to states.
- Masks obscure material detail → restore the full image and apply geometry to the frame.
