---
id: FF-TECH-0025
schema_version: 1
kind: technique
title: "Anodized micro-grain plate"
summary: "Subtle anisotropic SVG noise gives a flat instrument chassis the finish of brushed metal."
category: backgrounds
status: active
compatibility: "Use static CSS and a local SVG filter. Use flat neutral aluminum in forced colors or without SVG filters."
entry_type: technique
taste_theme: "T02 — Industrial Hardware Instrument"
select_when:
- "A matte faceplate needs separation from knobs."
- "The illustration uses one consistent machining direction."
avoid_when:
- "Fine texture would reduce small-label clarity."
- "Several live surfaces would need independent grain."
parameters:
- 'Fixed: Control legends sit on an opaque chassis.'
- 'Variable: Use 3–6% grain opacity and a 4:1 vertical-to-horizontal frequency ratio.'
- 'Fallback: Use flat neutral aluminum in forced colors or without SVG filters.'
responsive: "At 390px, crop the same grain around a single-column control stack. At 1440px, share one grain direction across the split readout and control bay."
purposes: [OPERATE, EXPERIENCE]
ambition: [RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SECTION, SURFACE]
technical_complexity: moderate
visual_complexity: moderate
interaction: "The material is inert and controls keep native click and Tab behavior."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Hide the filter presentation from AT and keep knob focus outlines clear of grain. Keep focus visible and preserve the settled state under reduced motion."
performance: "Reuse a small cached plate and leave turbulence parameters static."
---

# Anodized micro-grain plate

## Taste Signature

A narrow machining grain runs vertically across satin aluminum. Engraved labels and a flat center
keep it closer to laboratory equipment than a glossy card.

## Mechanism

Decorate a clipped pseudo-element with a local SVG plate using `feTurbulence` and an alpha transfer.
Fix the seed and crop the artwork with the chassis. Use CSS color when filter support or budget is
limited.

## Failure Modes & Guardrails

- Grain sparkles on small devices → reduce frequency and opacity together.
- Noise fills legends → inset legends onto uninterrupted solid strips.
