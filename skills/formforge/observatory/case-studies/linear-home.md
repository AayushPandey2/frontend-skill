---
id: FF-STUDY-0002
schema_version: 1
kind: study
title: Linear’s populated product demonstration
summary: The public product surface explains work by showing a populated issue and queues.
category: operational
status: active
compatibility: Apply the principles to issue-like work or trustworthy product demonstrations.
observations:
- Issue content is paired with activity and structured properties. Intake examples group work by stage.
inferences:
- Stable status placement and progressively revealed detail can reduce scanning cost.
purposes:
- PERSUADE
- OPERATE
ambition:
- RESTRAINED
intents:
- EXPLORE
- CREATE
- REFINE
scope:
- SURFACE
technical_complexity: moderate
visual_complexity: moderate
interaction: Behavior unverified
accessibility: No conformance inference from public demo
performance: No speed claim from marketing
relations:
  INSPIRED_BY:
  - FF-SRC-0002
  COMPLEMENTS:
  - FF-TECH-0003
  - FF-TECH-0004
evidence:
- kind: source_inspected
  method: Publisher homepage text inspection
  scope: Navigation labels, focused issue structure and grouped work
  result: PASS
  limitations: Extracted content. No live product interaction or performance measurement.
---

# Linear’s populated product demonstration

## Observed on the public page

The homepage presents a legible issue structure in extracted content. Workspace
navigation leads into a named issue, then a history of activity and a set of
properties. Later, intake is explained alongside populated groups that expose
stage, item identifiers and labels. Planning is demonstrated separately. The
surface is promotional, and its examples show the priorities of an operational UI.

## Interpretation

The focused issue has two temporal layers. The headline, status and priority
answer what needs attention now. Activity provides context when someone needs
to decide what to do next. For a research queue, assign stable positions to
record title and readiness. Move analysis notes into an expandable detail area.
In marketing, pick one sample task and show enough surrounding state to explain it.

## Unverified

The demo is public material and the authenticated product was not tested.
Rendered spacing, type, colors, images, keyboard behavior, responsive change,
animation and performance were not verified. Component internals and data
fetching are unknown. Borrow the hierarchy and use original or authorized data.

## Related knowledge

- INSPIRED_BY [FF-SRC-0002](../sources/linear-home.md).
- COMPLEMENTS [FF-TECH-0003](../../atlas/product/credible-product-demo.md).
- COMPLEMENTS [FF-TECH-0004](../../atlas/product/controlled-density.md).
