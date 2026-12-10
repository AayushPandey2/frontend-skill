---
id: FF-REC-0005
schema_version: 1
kind: recipe
title: Matte frame and contour samples
summary: Compare a localized highlight with a quiet contour texture and solid caption panels.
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
expected_behavior: Two responsive plates illustrate a concentrated shine and low-contrast contour
  repetition. Each specimen is described alongside its visual.
fallback: The complete caption stays visible with gradients or imagery unavailable.
verification:
- Compare 320 and 1100 CSS px, turn backgrounds off, and verify text and contrast on the solid
  panel.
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
  - FF-TECH-0016
  - FF-TECH-0017
evidence:
- kind: static_inspection
  method: Offline recipe and local resource validation
  scope: Original HTML, CSS and source boundaries
  result: PASS
  limitations: Structural check. See the release evidence for browser coverage.
---

# Matte frame and contour samples

Open [demo.html](demo.html) directly. Adapt [style.css](style.css) to the existing design system. The complete caption stays visible with gradients or imagery unavailable. Compare 320 and 1100 CSS px, turn backgrounds off, and verify text and contrast on the solid panel.

## Related knowledge

- [FF-TECH-0016](../../atlas/materials/matte-frame-and-focal-light.md)
- [FF-TECH-0017](../../atlas/backgrounds/texture-by-structure.md)
