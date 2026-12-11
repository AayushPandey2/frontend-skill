---
id: FF-TECH-0070
schema_version: 1
kind: technique
title: "Swiss isometric diagram plate"
summary: "A precise isometric SVG schematic pairs disciplined callout leaders with a numbered text key."
category: objects
status: active
compatibility: "Native HTML and CSS or local SVG. Keep the complete key and an uncluttered vector silhouette at narrow widths or in print."
entry_type: pattern
taste_theme: "T01 — Swiss Precision Editorial"
select_when:
- "An object has stable parts readers need to locate."
- "One projection can explain the mechanism without rotated views."
avoid_when:
- "Labels would crowd the graphic when translated."
- "A stylized projection would be mistaken for measured CAD."
parameters:
- 'Fixed: Each callout has a unique matching item in the HTML key.'
- 'Variable: Use 1.5px lines, one cobalt datum and 30° projection axes.'
- 'Fallback: Keep the complete key and an uncluttered vector silhouette at narrow widths or in print.'
responsive: "At 390px, place the key under the image and show number markers only. At 1440px, place the key beside the plate on aligned baseline tracks."
purposes: [INFORM, LEARN]
ambition: [RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT]
technical_complexity: simple
visual_complexity: moderate
interaction: "The static SVG does not capture input and key links stay in DOM order."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Provide an accessible figure name and retain all explanations in text. Keep focus visible and preserve the settled state under reduced motion."
performance: "Use one inline SVG with a limited path count and no filters."
---

# Swiss isometric diagram plate

## Taste Signature

The object sits on precise neutral stock with disciplined graphite construction lines. One cobalt
mark anchors the reading orientation.

## Mechanism

Draw simple paths in a fixed SVG `viewBox` and use non-scaling strokes. Pair numbered circles and
leader lines with an ordered HTML key outside the SVG.

## Failure Modes & Guardrails

- Leader lines intersect → resequence labels along the nearest edge.
- Numbers shrink below readability → increase marker size or move labels out of SVG.
