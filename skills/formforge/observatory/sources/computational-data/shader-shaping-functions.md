---
id: FF-SRC-0062
schema_version: 1
kind: source
title: "The Book of Shaders on shaping functions"
summary: "The chapter uses step and smoothstep to change the edge of a threshold."
category: documentation
status: active
compatibility: "Research reference only. Published material inspected."
url: https://thebookofshaders.com/05/
creator: "Patricio Gonzalez Vivo and Jen Lowe"
purposes:
- LEARN
- EXPERIENCE
ambition:
- RESTRAINED
- EXPRESSIVE
topics:
- "smoothstep"
- "gradient masks"
accessed_on: '2026-12-11'
availability: INSPECTED
inspected_material: "The chapter uses step and smoothstep to change the edge of a threshold."
license: Reference only. Confirm the terms for the exact material before acquisition.
redistribution: REFERENCE_ONLY
relations: {}
evidence:
- kind: source_inspected
  method: Read public primary publisher or maintainer material
  scope: "The chapter uses step and smoothstep to change the edge of a threshold."
  result: PASS
  limitations: "Publisher text only. Live behavior, accessibility and performance were outside scope."
---

# The Book of Shaders on shaping functions

[Primary publisher](https://thebookofshaders.com/05/)

## Observed in the source

The chapter uses step and smoothstep to change the edge of a threshold.

## Formforge adaptation

Apply one bounded transition curve to a mask or particle opacity. Keep a useful static silhouette when rendering or motion is unavailable.
