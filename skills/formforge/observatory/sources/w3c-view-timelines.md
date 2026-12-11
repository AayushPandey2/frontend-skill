---
id: FF-SRC-0003
schema_version: 1
kind: source
title: Scroll-driven Animations specification
summary: View progress timelines, named timeline ranges and view() notation.
category: specification
status: active
compatibility: Reference only. Inspect current material before drawing new conclusions.
url: https://www.w3.org/TR/scroll-animations-1/
creator: W3C CSS Working Group
purposes: [EXPERIENCE, INFORM]
ambition: [EXPRESSIVE, EXPERIMENTAL]
topics:
- scroll-motion
accessed_on: '2026-12-03'
availability: INSPECTED
inspected_material: View progress timelines, named timeline ranges and view() notation.
license: Redistribution rights for source material not established for FORMFORGE.
redistribution: REFERENCE_ONLY
relations: {}
evidence:
- kind: source_inspected
  method: Read primary publisher content via web text/index
  scope: View progress timelines, named timeline ranges and view() notation.
  result: PASS
  limitations: Working Draft. Syntax guidance does not establish current browser support or runtime smoothness.
---

# Scroll-driven Animations specification

View progress relates an element’s position in its scrollport to animation
progress. The draft distinguishes named ranges such as entry, cover and exit.
Use feature detection and a complete static layout. The pilot recipe is independently
written and includes no specification examples or diagrams.
