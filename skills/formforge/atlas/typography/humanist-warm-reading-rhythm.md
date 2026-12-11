---
id: FF-TECH-0090
schema_version: 1
kind: technique
title: "Humanist warm reading rhythm"
summary: "Open-aperture humanist type and generous leading create a calm rhythm on warm linen."
category: typography
status: active
compatibility: "Native HTML and CSS or local SVG. Use a system humanist or readable sans fallback with fluid spacing."
entry_type: technique
taste_theme: "T07 — Botanical / Organic Soft Surface"
select_when:
- "Readers spend several minutes in the same passage."
- "The surface can prioritize comfortable prose over maximum density."
avoid_when:
- "Body text is forced into very short uneven columns."
- "Fixed vertical heights will clip user spacing overrides."
parameters:
- 'Fixed: Copy remains selectable and headings establish the reading order.'
- 'Variable: Use 1.65 line height, 58–66ch max measure and .8–1.1em paragraph spacing.'
- 'Fallback: Use a system humanist or readable sans fallback with fluid spacing.'
responsive: "At 390px, use the natural column width and preserve the generous leading. At 1440px, cap the main prose measure and align footnotes beneath it or in a quiet margin."
purposes: [INFORM, LEARN, EXPERIENCE]
ambition: [RESTRAINED]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: simple
visual_complexity: minimal
interaction: "Keep native link underlines and visible focus in the reading flow."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Support user text spacing and zoom without cropping and use dark ink on linen. Keep focus visible and preserve the settled state under reduced motion."
performance: "Let text wrap in normal flow without measurement scripts."
---

# Humanist warm reading rhythm

## Taste Signature

Open forms and soft spacing feel warm without relying on hue. A clay note rule leaves the humanist
body face calm.

## Mechanism

Set prose with a unitless `line-height: 1.65` and a bounded ch measure. Use proportional paragraph
margins and avoid fixed heights on text containers.

## Failure Modes & Guardrails

- Long words force side scrolling → allow wrapping for long tokens and URLs.
- A large type override clips links → remove fixed heights and overflow clipping.
