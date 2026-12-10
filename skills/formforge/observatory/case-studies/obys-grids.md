---
id: FF-STUDY-0001
schema_version: 1
kind: study
title: Obys Grids as visual curriculum
summary: An expressive educational project uses layout systems as the subject and the teaching device.
category: expressive
status: active
compatibility: Transfer the composition principle to editorial or educational surfaces.
observations:
- Four layout families are named. Worked examples expose structural measurements.
inferences:
- Showing selected alignment rules can make the design concept easier to learn.
purposes:
- LEARN
- INFORM
- EXPERIENCE
ambition:
- EXPRESSIVE
intents:
- EXPLORE
- CREATE
scope:
- SURFACE
technical_complexity: moderate
visual_complexity: complex
interaction: Behavior unverified
accessibility: No keyboard or contrast claim
performance: No performance measurement
relations:
  INSPIRED_BY:
  - FF-SRC-0001
  COMPLEMENTS:
  - FF-TECH-0001
  - FF-TECH-0002
evidence:
- kind: source_inspected
  method: Publisher material and indexed text
  scope: Content hierarchy, explicit grid families and teaching sequence
  result: PASS
  limitations: No screenshots or browser interaction. Visual and technical implementation details remain
    uncertain.
---

# Obys Grids as visual curriculum

## Observed in publisher material

The studio describes Grids as an educational side project with concept, identity,
design and development work. The indexed public text labels four families, then
organizes examples around parameters and a walkthrough. Quantities such as column
count, margins and gutters become part of the content. The canon example frames
layout as a proportioning problem. The section on nonstandard grids leaves room
for composition to depart from regular columns when the idea benefits.

## Interpretation

The concept makes a normally invisible decision available to the reader.
A specimen plus a few named parameters can teach more than a decorative grid.
For a new editorial site, select one alignment seam that explains a content
relationship. Offset a figure by a few tracks while sharing an edge or baseline
with text. If the offset obscures reading order, collapse it first.

## Unverified

Rendered type, exact font identities, imagery and colors were not inspected here
as screenshots. Navigation control behavior, motion, input accessibility,
responsive changes and performance were not exercised. This analysis does not
identify the CSS, libraries or animation engine.

## Related knowledge

- INSPIRED_BY [FF-SRC-0001](../sources/obys-grids.md).
- COMPLEMENTS [FF-TECH-0001](../../atlas/composition/visible-structural-grid.md).
- COMPLEMENTS [FF-TECH-0002](../../atlas/composition/asymmetric-type.md).
