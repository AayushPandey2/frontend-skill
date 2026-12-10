---
id: FF-REC-0006
schema_version: 1
kind: recipe
title: Three sampler gate positions
summary: Compare a fixed instrument housing across three labeled gate states.
category: frontend
status: active
compatibility: Self-contained HTML and CSS with a static baseline.
technology:
- html
- css
dependencies:
  required: []
  optional: []
files:
- demo.html
- style.css
entrypoint: demo.html
license: MIT
attribution: FORMFORGE Contributors
provenance: Original FORMFORGE implementation.
expected_behavior: Three instrument modes share one housing and viewing angle. A different gate
  rotates between open, metered and sealed.
fallback: The three names and captions stand alone when decorative geometry is absent.
verification:
- Compare all three captions and the gate angles at narrow and wide sizes and with forced colors.
purposes:
- INFORM
- LEARN
- EXPERIENCE
ambition:
- RESTRAINED
- EXPRESSIVE
intents:
- CREATE
- REFINE
- EXTEND
- ADAPT
scope:
- COMPONENT
- SECTION
technical_complexity: simple
visual_complexity: moderate
interaction: Read in source order. The chapter enhancement follows scroll when supported.
accessibility: Text labels convey the subject and remain visible in the baseline.
performance: No scripts, network requests, fonts or added runtime dependencies.
relations:
  COMPLEMENTS:
  - FF-TECH-0018
evidence:
- kind: static_inspection
  method: Offline recipe and local resource validation
  scope: Original HTML, CSS and source boundaries
  result: PASS
  limitations: Structural check. See the release evidence for browser coverage.
---

# Three sampler gate positions

Open [demo.html](demo.html) directly. Adapt [style.css](style.css) to the existing design system. The three names and captions stand alone when decorative geometry is absent. Compare all three captions and the gate angles at narrow and wide sizes and with forced colors.

## Related knowledge

- [FF-TECH-0018](../../atlas/objects/serial-instrument-silhouettes.md)
