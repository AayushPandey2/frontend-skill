---
id: FF-TECH-0049
schema_version: 1
kind: technique
title: "Cinematic diagonal split hero"
summary: "An asymmetric matte diagonal joins a sculptural headline to one directionally lit photograph."
category: composition
status: active
compatibility: "Native HTML and CSS or local SVG. Use an intact rectangular image without clip-path or on narrow screens."
entry_type: pattern
taste_theme: "T06 — Atmospheric Editorial Luxury"
select_when:
- "The subject can survive a predictable edge crop."
- "The page has one editorial headline and one action."
avoid_when:
- "The diagonal would slice a face, caption or focus ring."
- "A centered or equally weighted reading order is required."
parameters:
- 'Fixed: Text and actions stay outside the clipped layer.'
- 'Variable: Use a 5:7 split, one 12–18° seam and a dark headline panel.'
- 'Fallback: Use an intact rectangular image without clip-path or on narrow screens.'
responsive: "At 390px, place the headline and action before an unmasked 4:5 frame. At 1440px, use the 5:7 split and clip only the media toward the copy edge."
purposes: [PERSUADE, EXPERIENCE]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SECTION, SURFACE]
technical_complexity: simple
visual_complexity: moderate
interaction: "Keep the image caption and action in source order and let the clip pass pointer events through."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Hold text on a solid matte panel and keep focus clear of the seam. Keep focus visible and preserve the settled state under reduced motion."
performance: "Reserve image aspect ratio and use a static polygon."
---

# Cinematic diagonal split hero

## Taste Signature

A deep matte panel frames a large high-contrast serif headline. The one diagonal cuts into lit
photography like an angled gallery mat.

## Mechanism

Use CSS Grid with two minmax tracks. Apply `clip-path: polygon()` to the image wrapper at a measured
breakpoint. Keep the caption, button and hit area as siblings outside the clip. See
[FF-REC-0012](../../laboratory/diagonal-split-hero/RECIPE.md).

## Failure Modes & Guardrails

- A translated heading encroaches on the seam → widen the copy track or stack early.
- The subject crosses the cut → move the crop's object position or use a square seam.
