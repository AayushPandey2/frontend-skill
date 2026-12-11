---
id: FF-TECH-0067
schema_version: 1
kind: technique
title: "Stepped sprite cursor blink"
summary: "Quantized sprite frames convey one retro progress beat while readable state stays fixed."
category: motion
status: active
compatibility: "Native HTML and CSS or local SVG. Show a steady glyph and the same state text under reduced motion."
entry_type: technique
taste_theme: "T08 — Retro-Futurist Pixel & Terminal"
select_when:
- "A pixel-themed specimen has a discrete frame sequence."
- "The state can be read without the cursor or sprite."
avoid_when:
- "A fast blink would affect a large screen area."
- "The animation would represent exact task progress without real data."
parameters:
- 'Fixed: State text and a real progress value remain present.'
- 'Variable: Use a few integer frames, `steps()` and a slow single pulse.'
- 'Fallback: Show a steady glyph and the same state text under reduced motion.'
responsive: "At 390px, use one static glyph next to the label when space is tight. At 1440px, allow a short sprite sequence in a dedicated indicator slot."
purposes: [OPERATE, EXPERIENCE]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: simple
visual_complexity: moderate
interaction: "Let keyboard users work normally while the sprite plays and offer Stop for any persistent effect."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Never flash more than three times per second and keep focus independent of the effect. Keep focus visible and preserve the settled state under reduced motion."
performance: "Move one clipped sprite strip by integer offsets."
---

# Stepped sprite cursor blink

## Taste Signature

A block cursor and quantized jumps evoke a tiny cartridge display. The actual task status remains
plain type beside it.

## Mechanism

Clip a small local sprite strip inside a fixed-size indicator and animate its transform with a
guarded `steps()` rule. Use a steady glyph as the default and render real progress in labeled HTML.

## Failure Modes & Guardrails

- A sprite frame lands between pixels → set integer step distances.
- The blink reads as input focus → keep it away from editable controls.
