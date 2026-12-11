---
id: FF-TECH-0039
schema_version: 1
kind: technique
title: "P3 translucent glass tints"
summary: "A narrow set of optically tinted panels gains chroma on P3 while retaining sRGB contrast pairs."
category: color
status: active
compatibility: "Use native CSS tokens and guarded Display-P3 colors. Use sRGB tokens, then an opaque panel where blur or transparency is unavailable."
entry_type: technique
taste_theme: "T09 — Spatial Glass & Optical Refraction"
select_when:
- "A glass surface has known backdrop ranges and tested ink."
- "The design benefits from one controlled wide-gamut glint."
avoid_when:
- "The foreground sits over uncontrolled user media."
- "A tint change would be the only state cue."
parameters:
- 'Fixed: Panels keep a stable minimum-opacity backing.'
- 'Variable: Pair an sRGB neutral pane with one P3 cyan or rose glint and fixed edge opacity.'
- 'Fallback: Use sRGB tokens, then an opaque panel where blur or transparency is unavailable.'
responsive: "At 390px, use more opaque panels as their reading regions stack. At 1440px, allow translucent side panels over a controlled dark backdrop."
purposes: [PERSUADE, EXPERIENCE]
ambition: [EXPRESSIVE, EXPERIMENTAL]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SURFACE]
technical_complexity: moderate
visual_complexity: rich
interaction: "Controls retain the same meanings and focus rings in both gamuts."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Measure composited text and focus against the lightest and darkest allowed pixels. Keep focus visible and preserve the settled state under reduced motion."
performance: "Override only two accent tokens and keep blur limited to one local pane."
---

# P3 translucent glass tints

## Taste Signature

Ice-blue and rose appear as narrow refractions on a neutral pane. The content layer reads with
stable ink while color lives at the perimeter.

## Mechanism

Use sRGB custom properties first. Add `color(display-p3 ...)` overrides only inside `@media
(color-gamut: p3)` and a color syntax support check. Place a measured translucent scrim underneath
text.

## Failure Modes & Guardrails

- P3 chroma makes an edge vibrate → reduce its chroma at the same lightness.
- Photo detail creates a bright hole in the scrim → use an opaque backing for that panel.
