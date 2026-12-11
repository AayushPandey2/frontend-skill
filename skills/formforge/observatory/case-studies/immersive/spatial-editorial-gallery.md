---
id: FF-STUDY-0036
schema_version: 1
kind: study
title: "Spatial 3D gallery and scroll-driven editorial canvas"
summary: "Use depth to orient a collection while keeping a full in-flow reading path."
category: expressive
status: active
compatibility: "Publisher articles inspected. Runtime motion, GPU load and accessibility of the reference demos were outside scope."
observations:
- "Atmospheric Depth Gallery documents depth-layered images and velocity-reactive movement. Sticky Grid Scroll stages an image grid around scroll progress."
inferences:
- "Use depth to establish which item leads, then settle each figure at a stable reading position."
purposes:
- EXPERIENCE
- EXPLORE
ambition:
- EXPERIMENTAL
intents:
- EXPLORE
- CREATE
scope:
- SURFACE
technical_complexity: moderate
visual_complexity: moderate
interaction: Verify the input path on the adapted surface.
accessibility: Verify keyboard reach, focus, contrast and reduced motion on the adapted surface.
performance: No runtime measurement.
relations:
  INSPIRED_BY:
  - FF-SRC-0003
  - FF-SRC-0052
  COMPLEMENTS:
  - FF-TECH-0068
  - FF-REC-0008
evidence:
- kind: source_inspected
  method: Read publisher documentation
  scope: "Atmospheric Depth Gallery documents depth-layered images and velocity-reactive movement. Sticky Grid Scroll stages an image grid around scroll progress."
  result: PASS
  limitations: "Publisher articles inspected. Runtime motion, GPU load and accessibility of the reference demos were outside scope."
---

# Spatial 3D gallery and scroll-driven editorial canvas

## Observed in publisher material

Atmospheric Depth Gallery documents depth-layered images and velocity-reactive movement. Sticky Grid Scroll stages an image grid around scroll progress. [Atmospheric Depth Gallery](https://tympanus.net/codrops/2026/03/09/building-a-scroll-reactive-3d-gallery-with-three-js-velocity-and-mood-based-backgrounds/) [Sticky Grid Scroll](https://tympanus.net/codrops/2026/03/02/sticky-grid-scroll-building-a-scroll-driven-animated-grid/)

## Interpretation

Use depth to establish which item leads, then settle each figure at a stable reading position. Begin with linked figures and visible captions in source order. Enhance one chapter with supported view timelines and a receding grid, then settle the figure as it enters. Restrict progressive blur to decorative edges. Under reduced motion, narrow screens or unsupported features, show the flat collection with every caption and link.

## Unverified

Publisher articles inspected. Runtime motion, GPU load and accessibility of the reference demos were outside scope.

## Related knowledge

- [FF-SRC-0003](../../sources/w3c-view-timelines.md)
- [FF-SRC-0052](../../sources/motion-space/codrops-scroll-timelines.md)
- [FF-TECH-0068](../../../atlas/motion/scroll-driven-3d-perspective-tilt.md)
- [FF-REC-0008](../../../laboratory/progressive-blur-rail/RECIPE.md)
