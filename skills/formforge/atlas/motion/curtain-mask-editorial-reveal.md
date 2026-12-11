---
id: FF-TECH-0065
schema_version: 1
kind: technique
title: "Curtain mask editorial reveal"
summary: "A single slow matte wipe reveals a photograph while the headline and action stay available."
category: motion
status: active
compatibility: "Native HTML and CSS or local SVG. Show the whole crop immediately under reduced motion."
entry_type: technique
taste_theme: "T06 — Atmospheric Editorial Luxury"
select_when:
- "The hero image rewards one deliberate reveal."
- "The complete still remains useful without movement."
avoid_when:
- "The wipe conceals an active control or primary message."
- "Repeating it would slow browsing between collection items."
parameters:
- 'Fixed: The headline and action are fully visible from the start.'
- 'Variable: Use a 350–500ms sweep with `cubic-bezier(0.22, 1, 0.36, 1)`.'
- 'Fallback: Show the whole crop immediately under reduced motion.'
responsive: "At 390px, keep the complete image static if a short screen would cut the reveal. At 1440px, allow one bounded decorative sweep inside the gallery frame."
purposes: [PERSUADE, EXPERIENCE]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: moderate
visual_complexity: moderate
interaction: "Activation and focus stay on stable links and can interrupt the decorative cue."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Never conceal the actual heading or focus target behind the mask. Keep focus visible and preserve the settled state under reduced motion."
performance: "Use one shallow clip or a translated cover and profile a representative device."
---

# Curtain mask editorial reveal

## Taste Signature

A charcoal matte opens onto lit photography like a small gallery curtain. Editorial type sets the
pace independently.

## Mechanism

Place a mask on an image sibling and animate a simple inset or translate a solid cover under
no-preference. Use the complete image baseline and switch out the cover before users interact with
the frame.

## Failure Modes & Guardrails

- The image remains blank after navigation → render the final image by default.
- The mask repaints an oversized layer → switch to a transformed cover bounded by the frame.
