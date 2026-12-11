---
id: FF-TECH-0016
schema_version: 1
kind: technique
title: Matte frame and focal light
summary: Reserve the strongest reflection for the object that deserves attention.
category: materials
status: active
compatibility: Adapt to approved project patterns and assets. Keep a text and native fallback.
entry_type: technique
taste_theme: "T06 — Atmospheric Editorial Luxury"
select_when:
- A product illustration, opening plate or focal media region needs depth without compromising
  text.
avoid_when:
- The reflective plane would sit beneath important text or compete with a primary action.
parameters:
- 'Fixed: Subject silhouette and independent legible caption survive every crop.'
- 'Variable: Set matte tone, light direction, highlight extent and guard space.'
- 'Fallback: Use a complete still or flat native CSS frame with the same caption.'
responsive: "At 390px keep the entire silhouette and place its caption below. At 1440px use a wider off-center matte and a quiet separate reading plane."
purposes:
- EXPERIENCE
- INFORM
- PERSUADE
ambition:
- RESTRAINED
- EXPRESSIVE
intents:
- CREATE
- REDESIGN
- REFINE
- ADAPT
scope:
- COMPONENT
- SECTION
- SURFACE
technical_complexity: simple
visual_complexity: moderate
interaction: Preserve existing behavior and supply an explicit static or native path.
accessibility: "Expose the silhouette and caption when color, imagery or motion is unavailable. Meet WCAG 2.2 AA for the actual colors and controls. Retain visible focus and a settled state under reduced motion."
performance: Decorative CSS gradients; no remote imagery, GPU dependency or code.
relations:
  INSPIRED_BY:
  - FF-STUDY-0019
  IMPLEMENTED_BY:
  - FF-REC-0005
evidence:
- kind: static_inspection
  method: Reviewed source studies and local implementation constraints
  scope: Selection, adaptation, and fallback rules
  result: PASS
  limitations: Check the linked implementation or phase report for exercised rendering and behavior.
---

# Matte frame and focal light

## Taste Signature

Use one bright reflection on a sculptural subject inside deep chiaroscuro.

## Mechanism

Keep repeated supporting surfaces diffuse and place one compact highlight inside the focal object. Use a separate, solid text plane. Set the composition and crop before choosing roughness, gradient or lighting values. Compare the highlighted form at narrow and wide widths, then inspect the frame without its background image. Keep headings and captions usable in both cases.

## Related knowledge

- [FF-STUDY-0019](../../observatory/case-studies/objects/material-derived-focal-hierarchy.md)
- [FF-REC-0005](../../laboratory/surface-study/RECIPE.md)
