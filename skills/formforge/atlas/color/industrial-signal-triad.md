---
id: FF-TECH-0033
schema_version: 1
kind: technique
title: "Industrial signal triad"
summary: "Three hardware signal colors identify armed, verified and caution states on neutral aluminum."
category: color
status: active
compatibility: "Native HTML and CSS or local SVG. Use text, icon shape and a solid separator under forced colors."
entry_type: technique
taste_theme: "T02 — Industrial Hardware Instrument"
select_when:
- "A chassis already labels its operating states."
- "Users need to tell a ready control from a warning at a glance."
avoid_when:
- "Orange, green and amber would all mean the same generic status."
- "The product already assigns conflicting colors to those states."
parameters:
- 'Fixed: Status is paired with a visible word and shape.'
- 'Variable: Use neutral chassis gray, one orange arm indicator, green verified and amber caution.'
- 'Fallback: Use text, icon shape and a solid separator under forced colors.'
responsive: "At 390px, put each lamp and label beside its control in one column. At 1440px, align the same triad through the bordered control bays."
purposes: [OPERATE, LEARN]
ambition: [RESTRAINED]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SURFACE]
technical_complexity: simple
visual_complexity: minimal
interaction: "Native toggles update their lamp and text together."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Test signal boundaries against the chassis and label every color state. Keep focus visible and preserve the settled state under reduced motion."
performance: "Set semantic CSS tokens at the chassis root and update a single state class."
---

# Industrial signal triad

## Taste Signature

Tiny amber, green and safety-orange lamps punctuate satin aluminum. Angled and circular marks keep
the state logic readable when the LEDs look alike.

## Mechanism

Declare `--armed`, `--verified` and `--caution` on the chassis. Place each color inside a bordered
indicator next to a visible label and pair every token with tested backing and text tokens.

## Failure Modes & Guardrails

- Amber and orange collapse at a glance → use distinct marker shapes.
- A disabled lab lamp looks active → keep a visible disabled label and neutral fill.
