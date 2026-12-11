---
id: FF-TECH-0097
schema_version: 1
kind: technique
title: "Duotone blend-mode poster"
summary: "Isolated multiply and screen layers push a photograph into a hard ink-and-acid poster palette."
category: visual-effects
status: active
compatibility: "Use native CSS with isolated blend layers. Show the approved monochrome or unmodified image without blend support."
entry_type: technique
taste_theme: "T04 — Neo-Brutalist Kinetic Poster"
select_when:
- "A silhouette or high-contrast photo survives threshold-like recoloring."
- "A legal, approved photo can be altered for the campaign."
avoid_when:
- "Exact colors communicate evidence or safety."
- "Live text would inherit blending with the image."
parameters:
- 'Fixed: The original silhouette and live text stay readable.'
- 'Variable: Use one acid ink color, one near-black shadow and a clear focal range.'
- 'Fallback: Show the approved monochrome or unmodified image without blend support.'
responsive: "At 390px, crop around the subject and keep text before the image. At 1440px, run the treated photo in a dedicated graphic block beside hard type."
purposes: [PERSUADE, EXPERIENCE, INFORM]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: moderate
visual_complexity: moderate
interaction: "Keep photographic effects inert and the CTA independent of blend scopes."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Put labels on opaque color pairs and retain the informational image description. Keep focus visible and preserve the settled state under reduced motion."
performance: "Limit blending to one isolated image group and avoid animating it."
---

# Duotone blend-mode poster

## Taste Signature

Acid midtones collide with dense black shadow like a two-ink street poster. The composition retains
raw edge cuts and exposed borders.

## Mechanism

Set `isolation: isolate` on the media wrapper. Use a grayscale media layer and add colored
backgrounds with localized `mix-blend-mode: multiply` and `screen` where supported. Keep live labels
outside the isolated group.

## Failure Modes & Guardrails

- Blending leaks into the page → isolate the smallest media wrapper.
- Important detail is crushed → adjust the photo midpoint or restore the unmodified version.
