---
id: FF-TECH-0071
schema_version: 1
kind: technique
title: "Bold monoline stamp emblem"
summary: "An oversized geometric vector seal punctuates a poster as a hard-edged section anchor."
category: objects
status: active
compatibility: "Native HTML and CSS or local SVG. Use a standard ink outline and visible label in monochrome."
entry_type: pattern
taste_theme: "T04 — Neo-Brutalist Kinetic Poster"
select_when:
- "A civic or cultural section needs an author-owned emblem."
- "A simple silhouette can survive one-color production."
avoid_when:
- "The mark would imply an unaffiliated official credential."
- "The outline resembles a control without a destination."
parameters:
- 'Fixed: Any authority claim has a visible truthful name.'
- 'Variable: Use one 3–5px ink stroke, one strong corner or circle and a clear edge.'
- 'Fallback: Use a standard ink outline and visible label in monochrome.'
responsive: "At 390px, place a small emblem in normal flow above its section heading. At 1440px, anchor a large seal to the outer grid edge beside the lead title."
purposes: [PERSUADE, INFORM]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT]
technical_complexity: simple
visual_complexity: moderate
interaction: "Keep the mark inert unless a real link supplies its named destination."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Expose authority and meaning in text and preserve focus outside linked art. Keep focus visible and preserve the settled state under reduced motion."
performance: "Draw one vector path or a small geometric group without filters."
---

# Bold monoline stamp emblem

## Taste Signature

A thick black line looks stamped across exposed paper. One acid block behind the seal distinguishes
the section like a hand-printed poster.

## Mechanism

Use an original inline SVG with `fill="none"`, a consistent stroke and a small fixed viewBox.
Position it using Grid and let the live heading carry the section name.

## Failure Modes & Guardrails

- The seal looks like an official award → remove implied authority language and retain the true title.
- Fine detail fragments at small sizes → simplify intersecting geometry.
