---
id: FF-TECH-0054
schema_version: 1
kind: technique
title: "Beveled chassis recess"
summary: "Paired light and dark one-pixel edges shape a shallow aluminum control recess."
category: materials
status: active
compatibility: "Native HTML and CSS or local SVG. Use a single CanvasText border in forced colors."
entry_type: technique
taste_theme: "T02 — Industrial Hardware Instrument"
select_when:
- "A control group needs a physical boundary inside a shared chassis."
- "A single consistent light direction is visible across the controls."
avoid_when:
- "Tiny repeated bevels would create glare or visual clutter."
- "The bevel would be read as an input state."
parameters:
- 'Fixed: The actual input border and focus cue remain independent.'
- 'Variable: Use two neutral 1px edges and a 2–4px inside radius.'
- 'Fallback: Use a single CanvasText border in forced colors.'
responsive: "At 390px, wrap controls into one recessed bay per group. At 1440px, align bays along a stable machining seam."
purposes: [OPERATE, LEARN]
ambition: [RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: simple
visual_complexity: moderate
interaction: "Use native controls in the bay and keep the recess inert."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Check meaningful control boundaries separately from the decorative bevel. Keep focus visible and preserve the settled state under reduced motion."
performance: "Use CSS borders and one static inset shadow per bay."
---

# Beveled chassis recess

## Taste Signature

Matte silver catches a thin upper edge and rolls into a darker lower wall. Tight radii suggest a
machined part.

## Mechanism

Set an opaque fill on a wrapper and use opposite-colored block borders plus a restrained inset
shadow. Keep the real input on top with its own ring.

## Failure Modes & Guardrails

- The inset shadow looks like a disabled field → limit it to non-interactive housing.
- Highlights point in conflicting directions → share one light-edge token.
