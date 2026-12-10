---
id: FF-SRC-0032
schema_version: 1
kind: source
title: GSAP ScrollTrigger playback and pinning
summary: The docs distinguish toggle-based triggering, direct or smoothed scrubbing, pinning and snapping.
category: documentation
status: active
compatibility: Research reference only. Published or static text evidence.
url: https://gsap.com/docs/v3/Plugins/ScrollTrigger/
creator: GSAP
purposes:
- EXPERIENCE
- INFORM
ambition:
- EXPRESSIVE
- EXPERIMENTAL
topics:
- scroll-motion
- pinning
- scrubbing
accessed_on: '2026-12-03'
availability: INSPECTED
inspected_material: Publisher material on scroll-motion, pinning, scrubbing.
license: Library distribution and individual demo assets have separate terms. No library or code was added.
redistribution: REFERENCE_ONLY
relations: {}
evidence:
- kind: source_inspected
  method: Read the primary publisher’s public text and headings via direct HTML extraction
  scope: The docs distinguish toggle-based triggering, direct or smoothed scrubbing, pinning and snapping.
  result: PASS
  limitations: API guidance only. No deployment, dependency approval or performance assumption follows from
    the documentation.
---

# GSAP ScrollTrigger playback and pinning

[Primary publisher](https://gsap.com/docs/v3/Plugins/ScrollTrigger/)

## Observed in the source

The docs distinguish toggle-based triggering, direct or smoothed scrubbing, pinning and snapping. They document viewport-based start and end positions and refresh on layout changes.

## Transfer to original work

Choose an explicit time model for a scroll effect. Use scrub only for progress that needs reversibility, and evaluate pinning against keyboard travel and available viewport height.

## Limits and rights

API guidance only. No deployment, dependency approval or performance assumption follows from the documentation. Library distribution and individual demo assets have separate terms. No library or code was added.

## Follow-up

When should a story stage release its pin, and what remains visible when text wraps or the media fails?
