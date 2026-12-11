---
id: FF-REC-0007
schema_version: 1
kind: recipe
title: Reversible survey chapter
summary: Use a static explanatory figure with a reversible scroll drawing on suitable layouts.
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
expected_behavior: A wide, tall layout draws the route along the reading chapter using a named
  view timeline. Scrolling back retraces the same transform.
fallback: Short, narrow, reduced-motion and unsupported views show a complete static route.
  Wide, tall layouts retain the sticky figure at either motion preference.
verification:
- Check forward, reverse and reduced motion, a short viewport, and the relationship of the sticky
  figure to its reading steps.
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
  - FF-TECH-0020
evidence:
- kind: static_inspection
  method: Offline recipe and local resource validation
  scope: Original HTML, CSS and source boundaries
  result: PASS
  limitations: Structural check. See the release evidence for browser coverage.
---

# Reversible survey chapter

Open [demo.html](demo.html) directly. Adapt [style.css](style.css) to the existing design system. Reduced-motion and unsupported views keep the full static route and notes. The figure stays sticky in wide, tall layouts and returns to the reading flow on short or narrow screens. Check forward, reverse and reduced motion, a short viewport, and the relationship of the sticky figure to its reading steps.

## Related knowledge

- [FF-TECH-0020](../../atlas/motion/reversible-chapter-sequence.md)
