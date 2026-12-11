---
id: FF-TECH-0095
schema_version: 1
kind: technique
title: "LED segment glow indicator"
summary: "A crisp segmented LED core carries status while a small static halo hints at powered hardware."
category: visual-effects
status: active
compatibility: "Native HTML and CSS or local SVG. Use solid borders and state words in forced colors, with no pulse under reduced motion."
entry_type: technique
taste_theme: "T02 — Industrial Hardware Instrument"
select_when:
- "An instrument has a short stable set of operating states."
- "A visible label can accompany every indicator."
avoid_when:
- "Glow would be the only condition shown."
- "Flashing LEDs would compete with urgent information."
parameters:
- 'Fixed: A color, shape and state label agree independently.'
- 'Variable: Use 3–5px segments, a bright core and a subdued halo under 8px radius.'
- 'Fallback: Use solid borders and state words in forced colors, with no pulse under reduced motion.'
responsive: "At 390px, place one indicator immediately beside its status text. At 1440px, align multiple indicators on the shared chassis grid."
purposes: [OPERATE, INFORM]
ambition: [RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: simple
visual_complexity: moderate
interaction: "Use native controls to change states and leave the LEDs themselves inert."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Check core against the device plate and retain visible state words without glow. Keep focus visible and preserve the settled state under reduced motion."
performance: "Use a radial gradient per active indicator, with no animation required for steady state."
---

# LED segment glow indicator

## Taste Signature

Small warm LEDs shine from dark wells in matte aluminum. An unblurred center preserves the sharply
segmented hardware form.

## Mechanism

Give each status a core using CSS background and border. Add a separate radial gradient behind it
with a measured alpha ceiling and mark purely decorative light layers hidden.

## Failure Modes & Guardrails

- Glow softens the diode shape → reduce the radius and keep a solid core.
- Two states look alike without hue → change their shape and label each explicitly.
