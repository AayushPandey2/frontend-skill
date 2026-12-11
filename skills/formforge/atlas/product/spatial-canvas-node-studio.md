---
id: FF-TECH-0084
schema_version: 1
kind: technique
title: "Spatial canvas node studio"
summary: "A node work surface layers static glass utilities over a bounded camera, a minimap and an equivalent list."
category: product
status: active
compatibility: "Native HTML and CSS with optional local JavaScript. Use an equivalent list editor and instant camera changes under reduced motion."
entry_type: pattern
taste_theme: "T09 — Spatial Glass & Optical Refraction"
select_when:
- "Spatial positions and relationships are meaningful to editing."
- "Every item can be selected and edited through a linear route."
avoid_when:
- "Editing or discovery relies solely on pan or drag."
- "Fixed frosted tools would repeatedly cover the selected node."
parameters:
- 'Fixed: The model, selection and camera are independent with stable node IDs.'
- 'Variable: Use one transform camera, a bounded working extent and persistent zoom and reset controls.'
- 'Fallback: Use an equivalent list editor and instant camera changes under reduced motion.'
responsive: "At 390px, open the list editor first and show the canvas as an optional view. At 1440px, expose the canvas and a stable side minimap with a direct list toggle."
purposes: [OPERATE, EXPLORE, EXPERIENCE]
ambition: [EXPERIMENTAL]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SURFACE]
technical_complexity: advanced
visual_complexity: rich
interaction: "Use named pan and zoom buttons, keyboard selection and a single-pointer alternative for moving or connecting nodes."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Keep focused items visible and keep toolbar text on a tested opaque floor. Keep focus visible and preserve the settled state under reduced motion."
performance: "Transform one stage per frame and update minimap bounds only when necessary."
---

# Spatial canvas node studio

## Taste Signature

Nodes sit behind one cool translucent tool plane with a small specular rim. The solid minimap gives
the apparently infinite field a clear reference point.

## Mechanism

Render the list as semantic HTML and use a bounded DOM stage with CSS transforms. Keep the HUD
outside the transformed stage and derive both minimap and list selection from the same model.

## Failure Modes & Guardrails

- A gesture moves the page and the canvas together → restrict gesture capture to the stage and retain an easy exit.
- Canvas coordinates grow indefinitely → clamp the camera and offer Fit or Reset.
