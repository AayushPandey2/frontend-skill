---
id: FF-TECH-0058
schema_version: 1
kind: technique
title: "Ceramic clay matte pill"
summary: "A rounded clay control uses a diffused warm shadow and a quiet opaque surface."
category: materials
status: active
compatibility: "Native HTML and CSS or local SVG. Use a solid border with no diffuse shadow in forced colors."
entry_type: technique
taste_theme: "T07 — Botanical / Organic Soft Surface"
select_when:
- "An earthy interface needs a soft action surface with a clear label."
- "A simple tactile cue is enough for state recognition."
avoid_when:
- "Exaggerated blur would make the control look detached."
- "The control sits on a low-contrast tint with no defined boundary."
parameters:
- 'Fixed: Keep a solid foreground and an explicit selected cue.'
- 'Variable: Use a clay fill, a thin warm rim and one wide low-alpha shadow.'
- 'Fallback: Use a solid border with no diffuse shadow in forced colors.'
responsive: "At 390px, keep pills wide enough to wrap labels without fixed height. At 1440px, place pills in a short row with consistent local spacing."
purposes: [OPERATE, EXPERIENCE]
ambition: [RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: simple
visual_complexity: moderate
interaction: "Use native button states and change fill or a check mark when selected."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Maintain text and boundary contrast across sage and linen and draw a distinct focus outline. Keep focus visible and preserve the settled state under reduced motion."
performance: "Use one bounded static shadow and avoid filter animation."
---

# Ceramic clay matte pill

## Taste Signature

Soft matte clay appears gently rounded where light meets the rim. Its color describes material while
the ring and label describe the action.

## Mechanism

Use an opaque CSS fill and `border-radius: 999px` with a low-alpha `box-shadow`. Add a defined
border and match the text token to every fill.

## Failure Modes & Guardrails

- The pill looks like a decorative tag → add a direct action label and distinct hover and focus.
- A deep shadow looks glossy → reduce opacity and increase blur only inside the allowed budget.
