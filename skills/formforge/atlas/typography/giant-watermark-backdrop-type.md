---
id: FF-TECH-0087
schema_version: 1
kind: technique
title: "Giant watermark backdrop type"
summary: "Oversized ghost lettering establishes a poster grid while functional foreground text remains distinct."
category: typography
status: active
compatibility: "Native HTML and CSS or local SVG. Hide the decorative duplicate in forced colors or when it conflicts with readable content."
entry_type: technique
taste_theme: "T04 — Neo-Brutalist Kinetic Poster"
select_when:
- "A short word can carry the scale of a poster without carrying meaning alone."
- "Foreground controls fit on a stable solid field."
avoid_when:
- "Duplicate type would be read as competing headlines."
- "Long words or zoom would spill out of the section."
parameters:
- 'Fixed: One live heading remains the accessibility and reading source.'
- 'Variable: Use condensed display lettering at `clamp(5rem, 22vw, 26rem)` and a quiet tint.'
- 'Fallback: Hide the decorative duplicate in forced colors or when it conflicts with readable content.'
responsive: "At 390px, crop the watermark behind the lower matte area and keep the full heading legible. At 1440px, run large lettering from edge to edge behind an off-center foreground panel."
purposes: [PERSUADE, EXPERIENCE]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: simple
visual_complexity: moderate
interaction: "Keep the decorative text inert and order controls independently of it."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Use `aria-hidden` on the duplicate and measure text and focus against the worst background. Keep focus visible and preserve the settled state under reduced motion."
performance: "Set one static typographic layer and clip only that layer."
---

# Giant watermark backdrop type

## Taste Signature

The word becomes a sheet of printed architecture across the poster. It has the scale of a sign and
the contrast of a watermark.

## Mechanism

Set the real heading in HTML and place a decorative duplicate inside an `overflow: clip` wrapper.
Size it with `clamp()` and give controls an opaque backing with sufficient space. See
[FF-REC-0012](../../laboratory/diagonal-split-hero/RECIPE.md).

## Failure Modes & Guardrails

- Letters produce page overflow → clip their own wrapper and keep the heading in flow.
- The duplicate interrupts reading → lower its contrast or remove it at that width.
