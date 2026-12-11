---
id: FF-TECH-0060
schema_version: 1
kind: technique
title: "Ribbed fluted glass panel"
summary: "Scoped backdrop blur and vertical specular bands create a translucent fluted divider."
category: materials
status: active
compatibility: "Use scoped CSS blur and static gradients. Use a solid pane if backdrop blur fails or in forced colors."
entry_type: technique
taste_theme: "T09 — Spatial Glass & Optical Refraction"
select_when:
- "A glass partition separates two optical planes."
- "Text can remain on an opaque inner backing."
avoid_when:
- "Moving media would expose control contrast gaps."
- "Several adjacent panes would require large filter regions."
parameters:
- 'Fixed: Labels remain on an opaque backing with an independent outline.'
- 'Variable: Use 8–16px flutes, restrained edge dispersion and 8–12px background blur.'
- 'Fallback: Use a solid pane if backdrop blur fails or in forced colors.'
responsive: "At 390px, retain only a short fluted band beside a solid panel. At 1440px, expose the flutes along one wide decorative side pane."
purposes: [EXPERIENCE, PERSUADE]
ambition: [EXPRESSIVE, EXPERIMENTAL]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: moderate
visual_complexity: rich
interaction: "The ribbed layer stays inert and any embedded controls use stable geometry."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Test foregrounds and focus on the solid backing and keep the reflective band decorative. Keep focus visible and preserve the settled state under reduced motion."
performance: "Limit backdrop blur to one bounded pane and keep the stripe pattern static."
---

# Ribbed fluted glass panel

## Taste Signature

Tall flutes break highlights into clear segments with faint cyan and rose fringes. The rim reads as
glass while the text sits on a clear plate.

## Mechanism

Layer a `repeating-linear-gradient()` above a guarded `backdrop-filter: blur()` layer. Add narrow
colored gradients at opposing outer edges to suggest dispersion and set them behind the content.

## Failure Modes & Guardrails

- Ribs alias at small scale → increase stripe spacing or drop the stripe layer.
- The view looks smeared → reduce filter radius and keep the highest sheen on one edge.
