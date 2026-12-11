---
id: FF-TECH-0026
schema_version: 1
kind: technique
title: "Raw hazard stripe band"
summary: "A bounded black-and-acid diagonal band punctuates an exposed poster seam."
category: backgrounds
status: active
compatibility: "Native HTML and CSS or local SVG. Use a solid ink rule in forced colors."
entry_type: technique
taste_theme: "T04 — Neo-Brutalist Kinetic Poster"
select_when:
- "A loud section break needs a visible edge."
- "No safety or warning state uses the same stripe in that context."
avoid_when:
- "The stripe could be read as an operational hazard."
- "It would compete with a poster already using dense type."
parameters:
- 'Fixed: The following heading remains inline and readable.'
- 'Variable: 135° angle, 8px ink and acid repeats, 12–20px band height.'
- 'Fallback: Use a solid ink rule in forced colors.'
responsive: "At 390px, render a 12px band above the heading. At 1440px, run a 20px band along the exposed section seam."
purposes: [INFORM, EXPERIENCE]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SECTION, SURFACE]
technical_complexity: simple
visual_complexity: moderate
interaction: "Treat the stripe as inert and leave controls outside it."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Use separate text and icon cues for genuine warnings. Keep focus visible and preserve the settled state under reduced motion."
performance: "Paint one fixed repeating gradient without transforms."
---

# Raw hazard stripe band

## Taste Signature

Exposed cuts and a full-strength acid stripe suggest screen-printed street posters. The band ends
hard at the same grid edge as the headline.

## Mechanism

Set a pseudo-element on the divider and fill it with `repeating-linear-gradient(135deg, var(--ink) 0
8px, var(--acid) 8px 16px)`. Keep it out of the content box and set `pointer-events: none`.

## Failure Modes & Guardrails

- Decoration reads as an alert → remove it near operational statuses.
- Hard stripes buzz against small text → move the seam to a separate row.
