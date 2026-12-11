---
id: FF-TECH-0043
schema_version: 1
kind: technique
title: "Stamped border action bar"
summary: "A row of ink-edged action stamps snaps flat when a control is pressed."
category: components
status: active
compatibility: "Native HTML and CSS or local SVG. Keep static borders and instant fill feedback under reduced motion."
entry_type: component
taste_theme: "T04 — Neo-Brutalist Kinetic Poster"
select_when:
- "A high-contrast campaign or civic action needs direct verbs."
- "A few buttons share one logical toolbar."
avoid_when:
- "Action labels are routinely long or localized into narrow slots."
- "Button depth could be mistaken for disabled status."
parameters:
- 'Fixed: Controls remain native and their hit boxes stay still.'
- 'Variable: Use 2px borders, a 4px hard shadow and a 2px press offset.'
- 'Fallback: Keep static borders and instant fill feedback under reduced motion.'
responsive: "At 390px, wrap buttons in DOM order and let the leading one fill a row. At 1440px, align the stamps to an exposed horizontal rule."
purposes: [OPERATE, PERSUADE]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT]
technical_complexity: simple
visual_complexity: moderate
interaction: "Activate native buttons with Tab and Enter or Space when applicable."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Keep the focus outline outside the stamp and retain the full hit area on press. Keep focus visible and preserve the settled state under reduced motion."
performance: "Transform only an inner face and avoid animating shadow spread."
---

# Stamped border action bar

## Taste Signature

Black outlines print hard against an acid block. The offset stamp edge is deliberately literal and
there is no blurred elevation.

## Mechanism

Wrap each label in an inner span. Give it a hard `box-shadow: 4px 4px 0` and flatten it in
`:active`. Keep the outer `button` geometry and reserve space for the shadow.

## Failure Modes & Guardrails

- Press movement shifts nearby controls → transform only the face.
- A shadow is clipped by the bar → pad the container beyond the largest offset.
