---
id: FF-TECH-0027
schema_version: 1
kind: technique
title: "Telemetry coordinate mesh"
summary: "A dim coordinate mesh and west-weighted vignette establish a stable telemetry plane."
category: backgrounds
status: active
compatibility: "Native HTML and CSS or local SVG. Retain labeled axes and remove decorative geometry in forced colors."
entry_type: technique
taste_theme: "T05 — Dark Telemetry & Command Deck"
select_when:
- "A command surface needs a stable position cue beside a plot."
- "The grid can share axes with an actual readout."
avoid_when:
- "The mesh might be mistaken for plotted data."
- "The command layer has many small focusable targets over the mesh."
parameters:
- 'Fixed: Labels and essential axes have their own opaque background.'
- 'Variable: 48px major spacing, 1px lines at 10–14% alpha and one low-glare radial falloff.'
- 'Fallback: Retain labeled axes and remove decorative geometry in forced colors.'
responsive: "At 390px, keep two major guides in the plot area and stack readouts below. At 1440px, run the full mesh behind a docked readout rail."
purposes: [OPERATE, INFORM]
ambition: [RESTRAINED]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SECTION, SURFACE]
technical_complexity: simple
visual_complexity: minimal
interaction: "The mesh never intercepts selection or pointer input."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Use visible axis labels and keep status and focus distinct from the mesh. Keep focus visible and preserve the settled state under reduced motion."
performance: "Limit gradients to the command stage and keep the paint static."
---

# Telemetry coordinate mesh

## Taste Signature

Slate recedes into an almost black edge. Crossings align with tabular coordinates, so the deck reads
as an instrument panel.

## Mechanism

Layer two orthogonal `repeating-linear-gradient()` fills beneath a radial vignette on the plot
backdrop. Share `--axis-offset` with the plot element and mute the mesh under strong marks.

## Failure Modes & Guardrails

- A graph dot vanishes at a crossing → lower mesh alpha under marks.
- Overlay controls lose their edges → move them to a solid command rail.
