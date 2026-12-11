---
id: FF-TECH-0093
schema_version: 1
kind: technique
title: "Variable-weight kinetic headline"
summary: "An animated variable font axis gives a playful headline a brief weight or width response within a stable slot."
category: typography
status: active
compatibility: "Native HTML and CSS or local SVG. Use default static type under reduced motion and for unsupported or missing axes."
entry_type: technique
taste_theme: "T10 — Playful Kinetic Toy & Campaign"
select_when:
- "A short title belongs to a link or an explicit campaign interaction."
- "A suitable variable face and tested axis range are already available."
avoid_when:
- "Line wrapping would change during interaction."
- "The headline is the only target for a hidden function."
parameters:
- 'Fixed: The live heading and target geometry retain the same size envelope.'
- 'Variable: Use a small measured weight or optical axis range and a 160–220ms response.'
- 'Fallback: Use default static type under reduced motion and for unsupported or missing axes.'
responsive: "At 390px, limit axis animation to a short one-line title or use static type. At 1440px, use a measured slot that fits both axis extremes and the fallback."
purposes: [PERSUADE, EXPERIENCE]
ambition: [EXPRESSIVE, EXPERIMENTAL]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: moderate
visual_complexity: rich
interaction: "Trigger only on a real interactive element’s hover or focus, or on an explicit demo control."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Keep keyboard focus clear and honor reduced motion with a static weight cue. Keep focus visible and preserve the settled state under reduced motion."
performance: "Prefer a stable-width grade axis and animate only one short headline."
---

# Variable-weight kinetic headline

## Taste Signature

Primary-color type swells like soft lettering on a toy package. Its broad strokes change briefly
while the line holds still.

## Mechanism

Use `font-variation-settings` with the font’s documented axes and measure real text at the extremes.
Prefer `GRAD` when it preserves advances. Enable a brief transition only under no-preference.

## Failure Modes & Guardrails

- Variable width reflows the section → reserve the widest layout or choose an axis with stable advances.
- Hover implies a clickable heading → attach response to a real link or button.
