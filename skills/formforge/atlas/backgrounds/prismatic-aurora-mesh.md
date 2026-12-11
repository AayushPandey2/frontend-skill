---
id: FF-TECH-0031
schema_version: 1
kind: technique
title: "Prismatic aurora mesh"
summary: "Overlapping color lobes and a thin caustic give a fixed background optical depth beneath glass."
category: backgrounds
status: active
compatibility: "Use native CSS gradients with optional OKLCH. Serve sRGB gradients and solid panels if advanced color or blur is unavailable."
entry_type: technique
taste_theme: "T09 — Spatial Glass & Optical Refraction"
select_when:
- "A few translucent panels share one light source."
- "The base remains legible without translucency."
avoid_when:
- "Dense forms require stable colors below every input."
- "Wide-gamut tint shifts could erase panel edges."
parameters:
- 'Fixed: Each panel has a tested opaque fallback.'
- 'Variable: Use two broad OKLCH lobes, one faint caustic and a neutral darkest stop.'
- 'Fallback: Serve sRGB gradients and solid panels if advanced color or blur is unavailable.'
responsive: "At 390px, crop to one lobe above a single-column panel stack. At 1440px, expose a second lobe near the outer edge of the wide stage."
purposes: [PERSUADE, EXPERIENCE]
ambition: [EXPRESSIVE, EXPERIMENTAL]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SECTION, SURFACE]
technical_complexity: moderate
visual_complexity: rich
interaction: "The backdrop accepts no input and remains still under reduced motion."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Check text and focus against the brightest composited patch and dark baseline. Keep focus visible and preserve the settled state under reduced motion."
performance: "Bound two radial gradients to one stage and keep filters off the page root."
---

# Prismatic aurora mesh

## Taste Signature

Cyan and rose lobes meet across a dark optical plane. A faint white streak evokes a caustic while
the panels retain a clean reading edge.

## Mechanism

Layer two opaque-base radial gradients using sRGB tokens. Override their stops inside `@supports
(color: oklch(60% .1 220))`. Clip a narrow gradient strip for the caustic and desaturate it below
labels.

## Failure Modes & Guardrails

- Overlap becomes a flat saturated cloud → lower the intersection chroma.
- Backdrop shows through focus → put the ring on a solid rim.
