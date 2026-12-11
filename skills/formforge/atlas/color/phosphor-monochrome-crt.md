---
id: FF-TECH-0038
schema_version: 1
kind: technique
title: "Phosphor monochrome palette"
summary: "A single phosphor hue steps through three readable text levels on charcoal."
category: color
status: active
compatibility: "Native HTML and CSS or local SVG. Use system text and borders in forced colors."
entry_type: technique
taste_theme: "T08 — Retro-Futurist Pixel & Terminal"
select_when:
- "A terminal-inspired pane needs a clear text hierarchy."
- "The aesthetic is intentional and the output is real text."
avoid_when:
- "Amber and emerald would become competing accents."
- "Dim mode needs text on translucent moving imagery."
parameters:
- 'Fixed: Primary, secondary and focus pairs all have explicit contrast floors.'
- 'Variable: Use one amber or emerald hue and three measured lightness levels.'
- 'Fallback: Use system text and borders in forced colors.'
responsive: "At 390px, drop any dim decorative hints and keep primary text for commands. At 1440px, give metadata the middle step and keep the dimmest step for inert decoration."
purposes: [OPERATE, EXPERIENCE]
ambition: [RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SURFACE]
technical_complexity: simple
visual_complexity: moderate
interaction: "Show active rows with a bracket and a border as well as color."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Maintain 4.5:1 text contrast at the dimmest used text step. Keep focus visible and preserve the settled state under reduced motion."
performance: "Use static colors and keep any optional glow off glyph edges."
---

# Phosphor monochrome palette

## Taste Signature

Phosphor amber or emerald evokes a single-channel terminal. Crisp glyph edges and steady intensity
keep it readable without a CRT effect.

## Mechanism

Define primary, secondary and marker foreground tokens against the same charcoal base. Reserve
`text-shadow` for decorative marks outside the reading area when used at all.

## Failure Modes & Guardrails

- Reduced opacity makes help text too dim → assign a measured foreground token.
- State differences merge into one hue → add brackets or status words.
