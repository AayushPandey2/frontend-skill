---
id: FF-TECH-0099
schema_version: 1
kind: technique
title: "Soft sun dapple mask"
summary: "A static soft-edged SVG mask scatters warm botanical light into a quiet side margin."
category: visual-effects
status: active
compatibility: "Use a small local SVG mask and native CSS. Use a flat linen trim when masks are unsupported or forced colors apply."
entry_type: technique
taste_theme: "T07 — Botanical / Organic Soft Surface"
select_when:
- "A garden or studio hero needs a gentle light cue."
- "The dapple can remain beside live text on solid stock."
avoid_when:
- "Spots would obscure labels or look like measurement markers."
- "The effect depends on a continuous animated filter."
parameters:
- 'Fixed: The reading surface stays plain and opaque.'
- 'Variable: Use three to five broad irregular shapes and a single low-radius soft edge.'
- 'Fallback: Use a flat linen trim when masks are unsupported or forced colors apply.'
responsive: "At 390px, use one cropped patch below the content. At 1440px, place the full dapple group within an outer margin."
purposes: [EXPERIENCE, PERSUADE]
ambition: [RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: moderate
visual_complexity: moderate
interaction: "Treat the dapple as decorative and keep links and buttons in ordinary flow."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Never cast the mask over focus outlines or live text and keep it static under reduced motion. Keep focus visible and preserve the settled state under reduced motion."
performance: "Filter a small local SVG region once and skip per-frame work."
---

# Soft sun dapple mask

## Taste Signature

Soft ochre patches look like light filtered through leaves. Sage and linen preserve calm away from
the copy.

## Mechanism

Use an SVG `mask` with irregular ellipses or organic paths, one bounded blur and a warm gradient
fill behind it. Clip the result to the decorative margin.

## Failure Modes & Guardrails

- Blur spills into the type column → bound the SVG and shrink the filter region.
- Identical dots look procedural → vary the size, spacing and shape of patches.
