---
id: FF-TECH-0005
schema_version: 1
kind: technique
title: Procedural line field
summary: Derive a quiet contour field from shared curves and reserve a solid reading area.
category: materials
status: active
compatibility: Works with native HTML and CSS. Integrate with approved project tokens.
entry_type: technique
taste_theme: "T01 — Swiss Precision Editorial"
select_when:
- The product has a material or signal metaphor that the field can support.
avoid_when:
- The pattern competes with dense data or creates apparent text underlines.
parameters:
- 'Fixed: The reading panel and meaningful marks are independent of the decorative field.'
- 'Variable: Set stroke spacing, curvature, opacity and a crop that preserves hierarchy.'
- 'Fallback: Use a solid stock token when the procedural field is hidden.'
responsive: "At 390px expose a cropped contour strip. At 1440px show a generous field and keep the inset text plane opaque."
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
- EXPLORE
- ADAPT
scope:
- SECTION
- SURFACE
technical_complexity: moderate
visual_complexity: moderate
interaction: Static pattern.
accessibility: "Decorative in CSS. Test text contrast against the ground color. Meet WCAG 2.2 AA for the actual colors and controls. Retain visible focus and a settled state under reduced motion."
performance: One compact local SVG, no continuous animation.
relations:
  IMPLEMENTED_BY:
  - FF-REC-0003
  COMPLEMENTS:
  - FF-TECH-0001
evidence:
- kind: static_inspection
  method: Editorial review
  scope: Entry selection and adaptation guidance
  result: PASS
  limitations: No live-agent or browser evaluation.
---

# Procedural line field

## Taste Signature

Set cool gray contours against neutral stock and align one measured edge to the opaque reading area.

## Mechanism

Use a small family of curves with a consistent direction, then vary spacing or amplitude
gradually. Let the field suggest a physical process without presenting it as data.
Place type on an opaque surface so crop and contrast can be adjusted independently.
Test low-density screens and zoom for distracting moiré patterns. If a line crosses an
action area, move the field or quiet it, rather than reducing text contrast.

## Related knowledge

- IMPLEMENTED_BY [FF-REC-0003](../../laboratory/line-field/RECIPE.md).
- COMPLEMENTS [FF-TECH-0001](../composition/visible-structural-grid.md).
