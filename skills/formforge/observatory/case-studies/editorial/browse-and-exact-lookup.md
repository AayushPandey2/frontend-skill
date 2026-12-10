---
id: FF-STUDY-0014
schema_version: 1
kind: study
title: Rijksmuseum and two paths into one collection
summary: Pair exact lookup with task-led exploration and preserve object identity between the landing
  view and item page.
category: expressive
status: active
compatibility: Collection entry with a scoped narrow capture. Consent overlay and missing item-route interaction
  limit claims.
observations:
- Collection labels expose separate discovery tasks.
inferences:
- Use consistent stable object naming across exploratory and exact lookup surfaces.
purposes:
- EXPLORE
- LEARN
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
accessibility: Keep a solid contrast-bearing layer under controls and review long heading wraps.
performance: No image delivery or search latency measurements.
relations:
  INSPIRED_BY:
  - FF-SRC-0018
evidence:
- kind: source_inspected
  method: Primary publisher documentation or content
  scope: Collection labels expose separate discovery tasks.
  result: PASS
  limitations: Item routes and private features outside this claim.
- kind: browser_rendered
  method: Inspection of rendered page or publisher specimen
  scope: The entry overlays collection controls on a low-detail image and has a broken final heading letter
    in the sampled narrow state.
  result: PASS
  limitations: Consent overlay present; no contrast or additional width measurements.
---

# Rijksmuseum and two paths into one collection

**Scope:** Visual composition study. Collection entry with a scoped narrow capture. Consent overlay and missing item-route interaction limit claims.

## Decision

When an archive serves a visitor who knows the object and one who simply wants to explore, place direct search and an intelligible discovery route near each other and converge on the same item record. Organize the choices by task rather than by a single navigation pattern.

## Composition and adaptation

The museum collection entry places search and discovery on a defocused image, while publisher labels distinguish exploring and arranging works. The low-detail image supplies a sense of collection without forcing recognition of one piece. The heading has enough display emphasis to identify the destination. In the inherited 390px state its last letter breaks onto another line; an overlay is also present, so the lesson is to test that title at clearance and text-scale extremes. Search-field and title sizing do not establish any particular grid or density scale.

For an original mineral archive, keep accession number, specimen name and provenance constant. Let a rock type survey and an exact accession query share its stable label and record link. A collection JPEG composed with an empty region or a controlled backdrop can frame the invitation at desktop. On narrow widths give search its own stable flow and let the long translated collection title wrap at word boundaries. A plain background and direct list preserve meaning if media fails. For a design asset repository, replace the scenic backdrop with one specimen cross-section and give similarly deliberate prominence to exact lookup. The mechanism fails when search is hidden behind attractive image-led exploration, or returning from an item loses the chosen query or group. Candidate R05-T15.


**Sources and credits:** [FF-SRC-0018](../../sources/editorial-type/rijks.md) — Rijksmuseum. Research reference only.

## Claim register

| ID | Classification | Claim | Evidence | Limitation |
| --- | --- | --- | --- | --- |
| C01 | PUBLISHER_DOCUMENTED | Collection labels expose separate discovery tasks. | Rijksmuseum collection landing text. | Item routes and private features outside this claim. |
| C02 | OBSERVED_VISUAL | The entry overlays collection controls on a low-detail image and has a broken final heading letter in the sampled narrow state. | Phase 05 1440 and 390 capture record. | Consent overlay present; no contrast or additional width measurements. |
| C03 | PROPOSED_ADAPTATION | Use consistent stable object naming across exploratory and exact lookup surfaces. | Original mineral and asset catalog proposals. | Verify direct links, long names and return context. |
