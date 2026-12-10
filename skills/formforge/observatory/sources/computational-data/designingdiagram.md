---
id: FF-SRC-0038
schema_version: 1
kind: source
title: Mechanical Watch interactive explanation
summary: The author builds an explanation from a mainspring and individual gear pairs to a complete movement.
category: publication
status: active
compatibility: Research reference only. Scoped Chromium render evidence.
url: https://ciechanow.ski/mechanical-watch/
creator: Bartosz Ciechanowski
purposes:
- LEARN
- INFORM
ambition:
- RESTRAINED
- EXPRESSIVE
topics:
- mechanical-objects
- interactive-explainers
- diagrams
accessed_on: '2026-12-03'
availability: INSPECTED
inspected_material: Publisher material on mechanical-objects, interactive-explainers, diagrams.
license: Diagrams, prose and implementation are reference only. Design an original mechanism illustration.
redistribution: REFERENCE_ONLY
relations: {}
evidence:
- kind: source_inspected
  method: Read the primary publisher’s public text and headings via direct HTML extraction
  scope: The author builds an explanation from a mainspring and individual gear pairs to a complete movement.
  result: PASS
  limitations: Published text and recorded browser states only. No claims about geometry internals, keyboard
    support or subsequent diagram interactions unless separately recorded.
- kind: browser_rendered
  method: Inspected local Chromium 150.0.7871.250 captures of the public URL at 1440 × 864 and 390 × 844 CSS
    px
  scope: The article intro remains identifiable and readable on the narrow capture and leads with explanatory
    prose. The interactive area did not meaningfully paint in these frames.
  result: PASS
  limitations: Static article structure only. Specific demonstration claims come from accompanying text, with
    no tested slider behavior.
---

# Mechanical Watch interactive explanation

[Primary publisher](https://ciechanow.ski/mechanical-watch/)

## Observed in the source

The author builds an explanation from a mainspring and individual gear pairs to a complete movement. Sliders are described for gear-ratio and speed demonstrations, with surrounding prose explaining the variable and predicted consequence.

**Browser observation.** The article intro remains identifiable and readable on the narrow capture and leads with explanatory prose. The interactive area did not meaningfully paint in these frames. Static article structure only. Specific demonstration claims come from accompanying text, with no tested slider behavior.

## Transfer to original work

Teach a mechanism through assembled stages and one controllable variable per scene. Keep the question and outcome readable without manipulating the diagram.

## Limits and rights

Published text and recorded browser states only. No claims about geometry internals, keyboard support or subsequent diagram interactions unless separately recorded. Diagrams, prose and implementation are reference only. Design an original mechanism illustration.

## Follow-up

Which stages require a change of viewpoint, and which can be represented with a labeled static sequence?
