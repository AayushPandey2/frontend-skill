---
id: FF-STUDY-0012
schema_version: 1
kind: study
title: MIT Technology Review and one editorial crop operation
summary: Repeat one geometric operation across pictures, display type and information callouts while leaving
  the reading structure legible.
category: expressive
status: active
compatibility: Pentagram documentation and published cover frame. Live publication CSS, fonts and responsive
  navigation outside scope.
observations:
- Pentagram describes a 45-degree geometry carried from the monogram through imagery, type and callouts.
inferences:
- Let one original boundary operation link different editorial media while critical text remains readable.
purposes:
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
visual_complexity: moderate
interaction: Live behavior unverified beyond declared study scope
accessibility: Protect object meaning from cropping and keep complete text available to readers.
performance: No performance or engine identification.
relations:
  INSPIRED_BY:
  - FF-SRC-0016
evidence:
- kind: source_inspected
  method: Primary publisher documentation or content
  scope: Pentagram describes a 45-degree geometry carried from the monogram through imagery, type and
    callouts.
  result: PASS
  limitations: Covers and editorial applications supplied by studio, not digital CSS.
- kind: browser_rendered
  method: Inspection of rendered page or publisher specimen
  scope: A published cover uses a saturated blue field and a black-and-white object cut by the graphic
    boundary.
  result: PASS
  limitations: Visual roles only; no official or sampled color values.
---

# MIT Technology Review and one editorial crop operation

**Scope:** Visual composition study. Pentagram documentation and published cover frame. Live publication CSS, fonts and responsive navigation outside scope.

## Decision

Apply a repeatable operation when a publication needs recognizable variation across unlike articles or formats. A cut, seam or join can be the constant. Keep format-dependent choices about scale and placement separate so the operation survives adaptation.

## Composition and visual language

Pentagram connects a documented 45-degree cut in the monogram to image cropping, typography and information callouts. The inspected publisher image showed a saturated blue cover field, a black-and-white object and a conspicuous crop. At macro scale it gives the issue a strong graphic silhouette. At section scale the boundary ties text and object framing together. At small scale avoid repeating a large-format cut where it would clip small letterforms or damage a data label. The published case-study page frames the work in a calmer context. Its narrow consent overlay limits the cover view and supplies no publication layout evidence.

The invariant is a deliberate geometric relationship, backed by repeated function such as "this edge introduces supporting information." Angle, crop size, anchor and frequency are variables in a new system. For a transit research journal use an offset three-step boundary to announce excerpts in covers and highlight comparisons in figures. For a medical archive use a shallow perpendicular notch to connect image, identifier and callout while leaving identifiers in a rectangular reading field. CSS clipping of independent decorative layers is useful when the media can tolerate it; precomposed art direction gives more control when semantic landmarks must survive narrow crops. The approach fails if a cut repeatedly lands on the subject, the author's name or the critical data feature. Candidate R05-T13.


**Sources and credits:** [FF-SRC-0016](../../sources/editorial-type/pentagram-mit.md) — Pentagram for MIT Technology Review. Research reference only.

## Claim register

| ID | Classification | Claim | Evidence | Limitation |
| --- | --- | --- | --- | --- |
| C01 | PUBLISHER_DOCUMENTED | Pentagram describes a 45-degree geometry carried from the monogram through imagery, type and callouts. | Primary studio breakdown. | Covers and editorial applications supplied by studio, not digital CSS. |
| C02 | OBSERVED_VISUAL | A published cover uses a saturated blue field and a black-and-white object cut by the graphic boundary. | Phase 05 studio-page visual inspection. | Visual roles only; no official or sampled color values. |
| C03 | PROPOSED_ADAPTATION | Let one original boundary operation link different editorial media while critical text remains readable. | Original transit and medical applications. | Test actual subject safe areas and longest labels. |
