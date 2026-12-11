---
id: FF-TECH-0068
schema_version: 1
kind: technique
title: "Scroll-driven 3D perspective tilt"
summary: "A glass-framed image straightens and expands as the figure approaches the center of its scrollport."
category: motion
status: active
compatibility: "Use native CSS view timelines and a static HTML figure. Render the settled flat figure where view timelines are missing or motion is reduced."
entry_type: technique
taste_theme: "T09 — Spatial Glass & Optical Refraction"
select_when:
- "A single feature benefits from a shift in viewing angle."
- "The flat image already explains the content."
avoid_when:
- "An interaction requires reaching the exact scroll state."
- "The tilt would obscure text or overlap adjacent panels."
parameters:
- 'Fixed: Controls and captions stay outside the transformed plane.'
- 'Variable: Use perspective near 900px, 8–12° starting tilt and a bounded entry range.'
- 'Fallback: Render the settled flat figure where view timelines are missing or motion is reduced.'
responsive: "At 390px, keep the complete flat figure and its caption in flow. At 1440px, allow one plane to settle from its tilted entry while preserving frame dimensions."
purposes: [EXPERIENCE, INFORM]
ambition: [EXPRESSIVE, EXPERIMENTAL]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: moderate
visual_complexity: rich
interaction: "The effect follows native scrolling and reverses without capturing input."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Keep interactive content on a flat plane with an unoccluded focus ring. Keep focus visible and preserve the settled state under reduced motion."
performance: "Animate transforms inside a bounded wrapper and keep scroll handlers out of the effect."
---

# Scroll-driven 3D perspective tilt

## Taste Signature

Specular edges make the incoming plane feel like angled glass. The image adds legibility as it
settles.

## Mechanism

Use `animation-timeline: view()` after the animation shorthand and an explicit entry range guarded
by feature support and no-preference. Transform the media wrapper and keep the outer figure in flow.
See [FF-STUDY-0036](../../observatory/case-studies/immersive/spatial-editorial-gallery.md).

## Failure Modes & Guardrails

- A figure overlaps following text → reduce scale or clip inside its frame.
- The animation restarts on reverse scroll → bind progress to the view timeline.
