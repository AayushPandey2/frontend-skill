---
id: FF-TECH-0101
schema_version: 1
kind: technique
title: "Progressive edge-blur mask"
summary: "Layered backdrop filters and gradient masks soften the decorative edge of a horizontal media surface."
category: visual-effects
status: active
compatibility: "Use native scrolling and guarded CSS backdrop filters and masks. Use a static scrim or a clean unfiltered edge without supported blur and masks."
entry_type: technique
taste_theme: "T09 — Spatial Glass & Optical Refraction"
select_when:
- "A scroll rail needs a low-key depth cue at its perimeter."
- "Clear captions and controls can live above the filtered layers."
avoid_when:
- "The filter would cover essential text or a focus ring."
- "A large full-page blur exceeds the device budget."
parameters:
- 'Fixed: Focused items and labels remain sharp at every scroll position.'
- 'Variable: Use two or three narrow layers with 3–12px blur and staggered mask lengths.'
- 'Fallback: Use a static scrim or a clean unfiltered edge without supported blur and masks.'
responsive: "At 390px, keep a narrow blur strip and allow clear padding around the focus area. At 1440px, use a wider staged perimeter while retaining a crisp center."
purposes: [EXPERIENCE, EXPLORE]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: moderate
visual_complexity: moderate
interaction: "Use a native scroll area with a visible focus ring or explicit controls and a plain unblurred end state."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Keep effects pointer-transparent and separate captions from blurred regions. Keep focus visible and preserve the settled state under reduced motion."
performance: "Filter a few bounded strips only and avoid animated blur radii."
---

# Progressive edge-blur mask

## Taste Signature

The outer edge softly loses depth before the center goes sharp. This reads like an optical seam
around glass rather than a dark overlay.

## Mechanism

Stack small absolute strips with increasing `backdrop-filter: blur()` values and graduated
`mask-image: linear-gradient()` lengths. Guard both features and place captions on a separate opaque
or measured scrim. See [FF-REC-0008](../../laboratory/progressive-blur-rail/RECIPE.md).

## Failure Modes & Guardrails

- The blur makes the focused target look disabled → scroll it outside the filter or narrow the overlay.
- Unaccelerated paint drops frames → use one static scrim.
