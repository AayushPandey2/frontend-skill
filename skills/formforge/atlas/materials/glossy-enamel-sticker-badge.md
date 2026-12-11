---
id: FF-TECH-0061
schema_version: 1
kind: technique
title: "Glossy enamel sticker badge"
summary: "A hard white die-cut rim and short enamel gleam distinguish playful labels from their backing."
category: materials
status: active
compatibility: "Native HTML and CSS or local SVG. Use visible text and a plain border in forced colors."
entry_type: technique
taste_theme: "T10 — Playful Kinetic Toy & Campaign"
select_when:
- "A toy-like campaign uses badges to identify chapters or modes."
- "Each badge can keep a short readable name."
avoid_when:
- "Badges would be used as empty ornament above every headline."
- "A gloss layer would cross small live glyphs."
parameters:
- 'Fixed: The badge word and meaning survive without the gloss.'
- 'Variable: Use a 2px white rim, solid candy fill and a narrow top sheen.'
- 'Fallback: Use visible text and a plain border in forced colors.'
responsive: "At 390px, use smaller badges within the normal label flow and allow wrapping. At 1440px, align larger stickers to one shared edge and reserve a quiet margin."
purposes: [INFORM, EXPERIENCE]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: simple
visual_complexity: moderate
interaction: "Leave informational badges inert. Use native buttons only when the badge performs an action."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Check the actual label against its tint and keep focus outside the die-cut rim. Keep focus visible and preserve the settled state under reduced motion."
performance: "Draw the sheen with one static gradient limited to the top strip."
---

# Glossy enamel sticker badge

## Taste Signature

A clean white border resembles a die-cut toy sticker. The gloss catches on the upper curve and stops
before the lettering.

## Mechanism

Layer a short translucent top gradient on a solid pill. Draw the rim with a border and place the
label above the gradient-free interior. Use a native link or button when interactive.

## Failure Modes & Guardrails

- The sheen bleaches the letters → stop the gradient before the baseline.
- White disappears on paper → add a contrasting thin outer ink edge.
