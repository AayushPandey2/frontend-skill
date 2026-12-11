---
id: FF-TECH-0047
schema_version: 1
kind: technique
title: "Liquid glass floating dock"
summary: "A floating pill groups persistent navigation behind a frosted rim and a steady control plane."
category: components
status: active
compatibility: "Native HTML and CSS or local SVG. Use an opaque matte dock and remove magnification under reduced motion."
entry_type: component
taste_theme: "T09 — Spatial Glass & Optical Refraction"
select_when:
- "A handful of destinations need quick reach over a spatial canvas."
- "The backdrop is constrained enough to test glass contrast."
avoid_when:
- "A persistent overlay would cover focused content."
- "Long labels cannot fit within the dock."
parameters:
- 'Fixed: Controls retain target geometry and a solid focus ring.'
- 'Variable: Use one localized blur, a 1px specular top edge and at most 8% inner-icon magnification.'
- 'Fallback: Use an opaque matte dock and remove magnification under reduced motion.'
responsive: "At 390px, use a bottom dock with safe-area padding or an in-flow nav if it would occlude content. At 1440px, float the dock over one edge and reserve space for focused content around it."
purposes: [OPERATE, EXPLORE, EXPERIENCE]
ambition: [EXPRESSIVE, EXPERIMENTAL]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT]
technical_complexity: moderate
visual_complexity: rich
interaction: "Use real links, `aria-current` and natural Tab order. Trigger optional magnification on focus and coarse-pointer press as appropriate."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Check the rim and focus against extreme backdrops and keep focused items unobscured. Keep focus visible and preserve the settled state under reduced motion."
performance: "Blur the dock only and transform icon art inside stable link boxes."
---

# Liquid glass floating dock

## Taste Signature

A thin white specular edge suggests curved glass over a cool backing. Identical labels and fixed
targets keep the dock closer to instrumentation than a card row.

## Mechanism

Start with a solid `nav` and use a guarded `backdrop-filter` on its background layer. Place links in
Flexbox and reserve safe-area and outline room. Magnify only a decorative icon when motion is
allowed.

## Failure Modes & Guardrails

- The dock covers a target during navigation → add scroll padding or return the dock to flow.
- Frost varies over photography → use a stronger scrim or the opaque fallback.
