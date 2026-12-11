---
id: FF-TECH-0059
schema_version: 1
kind: technique
title: "Scanline phosphor screen"
summary: "Static two-pixel scanlines and a restrained halo distinguish a phosphor display surround."
category: materials
status: active
compatibility: "Native HTML and CSS or local SVG. Remove texture and glow in forced colors."
entry_type: technique
taste_theme: "T08 — Retro-Futurist Pixel & Terminal"
select_when:
- "A terminal pane needs an authentic decorative edge."
- "The display text sits above the scanline layer on a solid backing."
avoid_when:
- "Scanlines must cross small text or status symbols."
- "The screen requires rapid alternating brightness."
parameters:
- 'Fixed: Text never relies on the scanline for a boundary.'
- 'Variable: Use a 2px repeat and less than 8% alpha around an opaque charcoal reading box.'
- 'Fallback: Remove texture and glow in forced colors.'
responsive: "At 390px, use scanlines on the header strip only. At 1440px, use a full perimeter around one untextured console."
purposes: [OPERATE, EXPERIENCE]
ambition: [RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: simple
visual_complexity: moderate
interaction: "The perimeter is inert and the console preserves normal selection and Tab behavior."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Keep glyphs free of scanlines and use a static focus outline with visible status words. Keep focus visible and preserve the settled state under reduced motion."
performance: "Keep one repeating gradient static and cap glow to the pane border."
---

# Scanline phosphor screen

## Taste Signature

A phosphor fringe and regular black spacing evoke screen hardware. The readable text area remains
clean under the pixel texture.

## Mechanism

Paint the frame with a `repeating-linear-gradient()` on a pseudo-element. Place an opaque layer
around command and data text and use a faint border shadow outside it.

## Failure Modes & Guardrails

- Thin lines moiré at zoom → remove the texture when the repeat visibly beats.
- Glow softens glyph edges → drop text-shadow and keep glow on the rim.
