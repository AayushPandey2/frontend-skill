---
id: FF-TECH-0050
schema_version: 1
kind: technique
title: "Botanical asymmetric mosaic"
summary: "Staggered photo and caption pairs alternate between tall and shallow frames at an unhurried pace."
category: composition
status: active
compatibility: "Use HTML figures and native Grid. Use complete rectangular images where masking obscures content."
entry_type: pattern
taste_theme: "T07 — Botanical / Organic Soft Surface"
select_when:
- "An ecology or studio story uses two complementary image shapes."
- "The caption stays attached to its figure throughout reflow."
avoid_when:
- "Visitors need direct tabular image comparisons."
- "Source order would be changed for visual pattern alone."
parameters:
- 'Fixed: Keep a figure and caption in one source-ordered unit.'
- 'Variable: Alternate 4:5 and 3:2 frames, use 24–48px gutters and one leaf-like crop.'
- 'Fallback: Use complete rectangular images where masking obscures content.'
responsive: "At 390px, use a single column and alternate natural-image proportions. At 1440px, use a staggered five-and-seven-track grid with two shared edges."
purposes: [INFORM, EXPLORE, EXPERIENCE]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SECTION, SURFACE]
technical_complexity: simple
visual_complexity: moderate
interaction: "Native figure links retain DOM order and never sit under a shifted neighbor."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Keep captions in opaque linen and explain meaningful crops in visible text or alt text. Keep focus visible and preserve the settled state under reduced motion."
performance: "Use static Grid placement and reserve every aspect ratio."
---

# Botanical asymmetric mosaic

## Taste Signature

A tall stem and a shallow soil study trade scale across soft linen. Staggering comes from image
proportions and quiet gaps.

## Mechanism

Use `figure` and `figcaption` in Grid with deliberately assigned spans. Align the first caption
group to one shared inset and create variation through `aspect-ratio`, using a soft mask only on
decorative crops.

## Failure Modes & Guardrails

- Masonry order confuses keyboard navigation → use explicit rows and meaningful DOM order.
- Repeated dead space feels accidental → align every second figure to the same seam.
