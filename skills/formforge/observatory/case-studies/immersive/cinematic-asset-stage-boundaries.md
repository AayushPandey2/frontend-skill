---
id: FF-STUDY-0026
schema_version: 1
kind: study
title: Synthetic Human and separating asset preparation from choreography
summary: Plan the mesh and material handoff before authoring real-time movement, then give the static
  and motion versions independent acceptance criteria.
category: expressive
status: active
compatibility: Lusion with Fantasy, publisher documentation. Campaign motion, measured optimizations and
  implementation internals unverified.
observations:
- Lusion identifies Houdini-based asset optimization, procedural animation and front-end production roles.
inferences:
- Use separately inspectable handoffs from asset creation to static and runtime states.
purposes:
- EXPERIENCE
- PERSUADE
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
accessibility: Offer a still and usable content before the optional animated layer.
performance: Publisher optimization claims remain attributed; engineering alternatives are hypotheses.
relations:
  INSPIRED_BY:
  - FF-SRC-0030
evidence:
- kind: source_inspected
  method: Primary publisher documentation or content
  scope: Lusion identifies Houdini-based asset optimization, procedural animation and front-end production
    roles.
  result: PASS
  limitations: No inspected production files, shader, device benchmarks or independently measured results.
---

# Synthetic Human and separating asset preparation from choreography

**Scope:** Documented mechanism study. Lusion with Fantasy, publisher documentation. Campaign motion, measured optimizations and implementation internals unverified.

## Decision

Separate the cost of making a cinematic object, shipping it, moving it and interacting with it. Choose movement only if it reveals a transformation or the purpose of the object. For an opening that must communicate a single product premise the still should pass before animation work begins.

## Production stages

Lusion attributes real-time asset optimization to a Houdini FX workflow and identifies procedural animation, visual effects and the interactive front end as parts of the same production. These statements establish responsibility and reported workflow, without revealing precise assets, operations, material parameters or run-time savings. An original portable pipeline could use a high-resolution source form, a simplified runtime mesh with authored normals, a delivery package with named material and animation channels, a scene that maps each channel to a visible state, separately selected user interactions, and a still exported from a comparable viewpoint. Audit which geometry communicates silhouette, and which visual detail can be baked into a surface or omitted from a weak-device tier.

A fictional assistive gripper could reveal grasp states using three separate assembly segments. A materials exhibit could show a controlled reflective shift to demonstrate a surface property, with a still before/after comparison. Keep silhouette, explanatory labels and chosen focal viewpoint invariant. Vary render fidelity, segment count and movement in the optional layer. Pre-rendered stills have predictable framing, a video sequence gives directed motion, and real-time rendering allows user-selected views with higher integration and testing cost. The option fails when procedural motion obscures the explanatory object or when media availability determines access to the main proposition. Candidate R05-T27, with initial object definitions in later research.


**Sources and credits:** [FF-SRC-0030](../../sources/motion-space/lusion-human.md) — Lusion in partnership with Fantasy. Research reference only.

## Claim register

| ID | Classification | Claim | Evidence | Limitation |
| --- | --- | --- | --- | --- |
| C01 | PUBLISHER_DOCUMENTED | Lusion identifies Houdini-based asset optimization, procedural animation and front-end production roles. | Lusion Synthetic Human case description. | No inspected production files, shader, device benchmarks or independently measured results. |
| C02 | PROPOSED_ADAPTATION | Use separately inspectable handoffs from asset creation to static and runtime states. | Gripper and materials adaptations. | Freeze budgets and measure them only on an implemented original fixture. |
