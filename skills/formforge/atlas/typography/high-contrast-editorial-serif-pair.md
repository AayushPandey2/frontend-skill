---
id: FF-TECH-0089
schema_version: 1
kind: technique
title: "High-contrast editorial serif pair"
summary: "A sculptural optical-size display serif leads restrained neutral body copy on a quiet gallery plane."
category: typography
status: active
compatibility: "Native HTML and CSS or local SVG. Use Georgia or another approved serif with safe metrics when optical sizing is unavailable."
entry_type: technique
taste_theme: "T06 — Atmospheric Editorial Luxury"
select_when:
- "Short editorial headlines benefit from distinctive contrast and contours."
- "The selected font and fallback cover the required scripts."
avoid_when:
- "Thin strokes would disappear at small sizes or on moving media."
- "The type pairing must support dense operational tables."
parameters:
- 'Fixed: Live headline and prose retain distinct roles and reading order.'
- 'Variable: Use large optical sizing, a restrained neutral body face and a 55–65ch prose measure.'
- 'Fallback: Use Georgia or another approved serif with safe metrics when optical sizing is unavailable.'
responsive: "At 390px, use a moderate display size with a wider line height and a full-width text column. At 1440px, set a larger off-center display line and a distinct narrower body measure."
purposes: [PERSUADE, INFORM, EXPERIENCE]
ambition: [RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: simple
visual_complexity: moderate
interaction: "Any headline link preserves normal link behavior and a visible outline."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Use opaque ground behind thin letterforms and test fallback at enlarged text sizes. Keep focus visible and preserve the settled state under reduced motion."
performance: "Use installed or already approved faces and limit new weight requests."
---

# High-contrast editorial serif pair

## Taste Signature

Strong thick-to-thin contrast gives the heading a sculptural silhouette. The body quietly recedes
against a matte gallery wall.

## Mechanism

Use `font-optical-sizing: auto` on the display face where the font supports it. Pick a body face
with stable metrics and forms and set type scales in rem with a controlled measure.

## Failure Modes & Guardrails

- Thin serifs vanish over photos → back the text with a solid ground or use a stronger weight.
- Fallback turns a two-line title into four → tune size and measure from real copy.
