---
id: FF-STUDY-0023
schema_version: 1
kind: study
title: Bruno Simon and spatial browsing with explicit recovery
summary: Treat the exploratory world as a discovery layer, with destinations, camera control, recovery
  and input alternatives designed as a contract.
category: expressive
status: active
compatibility: Partial live desktop scene and author control inventory. Driving, project arrival and touch
  remain unverified.
observations:
- Bounded hardware-enabled samples revealed a luminous ring and then a car and vegetation against a marked
  dark field.
inferences:
- Keep a directly navigable destination index next to the optional scene.
purposes:
- EXPERIENCE
- EXPLORE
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
accessibility: Keep direct destinations and an ordinary exit independently reachable by keyboard.
performance: No engine confirmation or loading and frame-rate benchmark.
relations:
  INSPIRED_BY:
  - FF-SRC-0027
evidence:
- kind: browser_rendered
  method: Inspection of rendered page or publisher specimen
  scope: Bounded hardware-enabled samples revealed a luminous ring and then a car and vegetation against
    a marked dark field.
  result: PASS
  limitations: Opening fragment only; input and loading cannot be disentangled.
- kind: source_inspected
  method: Primary publisher documentation or content
  scope: The current author page lists separate movement, map, camera and reset controls across input
    families.
  result: PASS
  limitations: Documented controls, with neither alternate inputs nor full destinations verified.
---

# Bruno Simon and spatial browsing with explicit recovery

**Scope:** Visual composition study. Partial live desktop scene and author control inventory. Driving, project arrival and touch remain unverified.

## Decision

Choose spatial browsing when travel teaches adjacency, context or discovery. Give visitors clear ways to orient, get unstuck and reach a known destination. Allocate a conventional route to essential content so navigating the world stays a meaningful choice.

## Scene and controls

The author invites visitors to drive around to discover the portfolio and lists separate movement, camera, map, interaction and respawn inputs alongside mobile and gamepad instructions. Two early hardware-enabled frames show a bright ring suspended over a dark receding landmark grid. A later frame reveals a car and vegetation on a platform at the ring. The ground markers establish orientation and the bright stage separates the first object from peripheral space. Tab and Up were sent during emergence. The frames cannot establish control response because loading and input overlap. The author labels touch controls, which were not exercised. The separately versioned 2019 portfolio repository supplies no current renderer verification.

## Transfer and failure conditions

Keep destination identity, orientation reference and a way out invariant. Vary terrain, input mapping, viewpoints, and sensory fidelity. For a nature reserve, make the spatial view optional and connect scene landmarks with a list of accessible trailheads. For an industrial facility orientation tool, label exits and zones, sync a current-location indicator and allow return to a previous stable viewpoint. Camera and locomotion can have independent controls with explicit reset. A labeled map or SVG view can teach geography without a 3D scene. A 3D path earns its cost when obstacles, proximity or depth matter to the lesson. Provide a low-capability route before loading heavy assets. Failure comes from hidden required work, touch-only gestures, surprise loss of orientation and controls explained after they are needed. Candidate R05-T24.


**Sources and credits:** [FF-SRC-0027](../../sources/motion-space/bruno.md) — Bruno Simon with collaborators including Kounine. Research reference only.

## Claim register

| ID | Classification | Claim | Evidence | Limitation |
| --- | --- | --- | --- | --- |
| C01 | OBSERVED_VISUAL | Bounded hardware-enabled samples revealed a luminous ring and then a car and vegetation against a marked dark field. | Bruno desktop offscreen paint samples near 9.5–13.7 seconds after navigation wait. | Opening fragment only; input and loading cannot be disentangled. |
| C02 | PUBLISHER_DOCUMENTED | The current author page lists separate movement, map, camera and reset controls across input families. | Bruno Simon current public HTML control inventory. | Documented controls, with neither alternate inputs nor full destinations verified. |
| C03 | PROPOSED_ADAPTATION | Keep a directly navigable destination index next to the optional scene. | Nature reserve and facility directions. | Test keyboard reach, touch, reset, loading failure and return path. |
