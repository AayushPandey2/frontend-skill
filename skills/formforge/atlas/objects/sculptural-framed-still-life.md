---
id: FF-TECH-0073
schema_version: 1
kind: technique
title: "Sculptural framed still life"
summary: "An editorial mat and sparse caption give a single sculptural object gallery weight."
category: objects
status: active
compatibility: "Native HTML and CSS or local SVG. Render a complete still frame and caption with ordinary HTML if masking is unavailable."
entry_type: pattern
taste_theme: "T06 — Atmospheric Editorial Luxury"
select_when:
- "One approved photograph or original emblem can carry the story."
- "The object has a confident silhouette and directional light."
avoid_when:
- "A group of objects needs equal-weight technical comparison."
- "Crops would remove the features named by the caption."
parameters:
- 'Fixed: Keep the silhouette and key attachment points intact.'
- 'Variable: Use a 4:5 portrait mat, generous dark margins and a narrow serif caption.'
- 'Fallback: Render a complete still frame and caption with ordinary HTML if masking is unavailable.'
responsive: "At 390px, use a centered 4:5 image and a caption below in natural flow. At 1440px, off-center the framed object and align the caption with a nearby editorial edge."
purposes: [PERSUADE, EXPERIENCE, INFORM]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT]
technical_complexity: simple
visual_complexity: moderate
interaction: "Image viewing remains optional and any enlargement opens through a labeled native control."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Use purposeful alt text when the artifact conveys information and keep caption contrast solid. Keep focus visible and preserve the settled state under reduced motion."
performance: "Reserve the aspect ratio and use properly sized, approved images without live filters."
---

# Sculptural framed still life

## Taste Signature

A rim-lit object sits inside a deep matte frame like a single gallery acquisition. Sparse captions
leave the metal or ceramic surface room to read.

## Mechanism

Use `figure`, `img` with explicit dimensions and `figcaption`. Pair a flat dark mat with
`object-fit: contain` when shape matters and use a vetted crop only when safe.

## Failure Modes & Guardrails

- A dramatic shadow hides the named detail → lift the photo exposure or provide a credited detail view.
- The mat looks like a card grid → preserve one focal plate and simplify surrounding surfaces.
