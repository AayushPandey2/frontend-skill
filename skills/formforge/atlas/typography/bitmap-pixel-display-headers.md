---
id: FF-TECH-0091
schema_version: 1
kind: technique
title: "Bitmap pixel display headers"
summary: "Crisp bitmap-style headings mark terminal panes while body text stays comfortably readable."
category: typography
status: active
compatibility: "Use live HTML headings and optional local SVG artwork. Use a legible system monospace if the display face is missing or zoom creates artifacts."
entry_type: technique
taste_theme: "T08 — Retro-Futurist Pixel & Terminal"
select_when:
- "A retro theme uses short display labels."
- "A suitable licensed bitmap face or original vector title treatment is already available."
avoid_when:
- "Long prose would be forced into grid-based glyphs."
- "Essential titles would exist only as decorative images."
parameters:
- 'Fixed: Heading text remains live and usable with any fallback.'
- 'Variable: Use an integer-scaled 1-bit grid for short display roles and monospace body text.'
- 'Fallback: Use a legible system monospace if the display face is missing or zoom creates artifacts.'
responsive: "At 390px, limit pixel display to the title and use standard heading sizes below. At 1440px, allow a larger integer scale for primary pane headings only."
purposes: [EXPERIENCE, INFORM]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: simple
visual_complexity: moderate
interaction: "Headings are inert unless associated with real link targets."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Keep semantic headings and use CSS to hide any duplicate decorative glyph art from AT. Keep focus visible and preserve the settled state under reduced motion."
performance: "Use one authorized display face or a small SVG ornament with no extra effects."
---

# Bitmap pixel display headers

## Taste Signature

A limited bitmap grid makes pane headings look like cartridge title plates. Plain monospace body
text preserves legibility between titles.

## Mechanism

Use live HTML headings and an approved display face where available. For optional pixel artwork use
integer-scaled local SVG with `shape-rendering="crispEdges"`, and keep it supplemental.

## Failure Modes & Guardrails

- Thin pixel shapes blur at arbitrary zoom → rely on the live heading fallback.
- A bitmap title looks like a disabled control → reserve the treatment for headings only.
