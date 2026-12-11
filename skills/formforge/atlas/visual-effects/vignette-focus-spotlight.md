---
id: FF-TECH-0098
schema_version: 1
kind: technique
title: "Vignette focus spotlight"
summary: "A quiet edge-darkening scrim guides attention toward one gallery artifact without tinting labels."
category: visual-effects
status: active
compatibility: "Native HTML and CSS or local SVG. Remove the vignette and use a complete framed still with no masks."
entry_type: technique
taste_theme: "T06 — Atmospheric Editorial Luxury"
select_when:
- "An image has one clear focal area."
- "The surrounding frame is allowed to fall into shadow."
avoid_when:
- "The edges contain evidence or comparable features."
- "A vignette would be applied to multiple competing cards."
parameters:
- 'Fixed: Essential image detail and caption remain visible.'
- 'Variable: Use a 55–75% clear center and a gradual low-chroma edge falloff.'
- 'Fallback: Remove the vignette and use a complete framed still with no masks.'
responsive: "At 390px, use a shallow vignette following the safer crop center. At 1440px, align a wide radial scrim to the object’s actual focal point."
purposes: [PERSUADE, EXPERIENCE]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: simple
visual_complexity: moderate
interaction: "The scrim is inert and leaves controls and media links independent."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Keep type outside varying image luminance and do not darken required features. Keep focus visible and preserve the settled state under reduced motion."
performance: "Render one static gradient on a tightly bounded image frame."
---

# Vignette focus spotlight

## Taste Signature

A soft black edge gives the artifact a pool of light. Negative space around the central form feels
like a dark gallery wall.

## Mechanism

Use a pseudo-element with `radial-gradient(ellipse at var(--focus-x) var(--focus-y), transparent
55%, var(--edge))`. Keep the caption and controls outside the gradient.

## Failure Modes & Guardrails

- The edges look clipped instead of shaded → lengthen the transition stops.
- The image crop moves but the vignette stays centered → set the focus token with the crop.
