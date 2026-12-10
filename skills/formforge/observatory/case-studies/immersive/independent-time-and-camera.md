---
id: FF-STUDY-0024
schema_version: 1
kind: study
title: NASA Eyes and independent time and viewpoint
summary: Keep simulation time, viewpoint, selection and narrative destinations separately controlled so
  one exploratory action has a clear consequence.
category: expressive
status: active
compatibility: Live desktop simulation and scoped time and camera inputs. Object selection, touch and
  scientific accuracy outside the exercised scope.
observations:
- NASA describes navigable time and links to specific mission event states.
inferences:
- Give the visitor independently named world, time and viewpoint states with explicit resets.
purposes:
- LEARN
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
interaction: Exercised scope in claim register
accessibility: Provide explicit time state, named viewpoints and a static or text route to core facts.
performance: No simulation validation, GPU performance or accessibility audit.
relations:
  INSPIRED_BY:
  - FF-SRC-0028
evidence:
- kind: source_inspected
  method: Primary publisher documentation or content
  scope: NASA describes navigable time and links to specific mission event states.
  result: PASS
  limitations: Educational description; data accuracy and implementation not verified.
- kind: browser_rendered
  method: Inspection of rendered page or publisher specimen
  scope: Rendered orbital field shares the viewport with a featured-event list and separate time and camera-oriented
    controls.
  result: PASS
  limitations: One desktop opening view.
- kind: interaction_tested
  method: Public input or exercised navigation
  scope: Pause changed the rate label, Right adjusted the expanded rate, and a later camera drag tilted
    the orbit display.
  result: PASS
  limitations: No independent position measurement, object selection, touch or clock-lock assertion.
---

# NASA Eyes and independent time and viewpoint

**Scope:** Interaction study. Live desktop simulation and scoped time and camera inputs. Object selection, touch and scientific accuracy outside the exercised scope.

## Decision

Choose space and time controls when both axes explain the subject. Make it possible to hold either one stable while changing the other. If a reader cannot distinguish when a scene changed from where they are looking, more depth impairs the explanation.

## Composition and behavior

NASA and JPL describe time travel through solar system objects and mission events. In the sampled live view, the orbital field dominates, dark background recedes, and labeled orbital marks provide spatial references. A column of featured events offers concrete starting points; a time strip and a separate control cluster frame the field. Selecting Pause changed the rate label from real rate to paused. Expanding time controls and pressing Right on the range changed the reported rate to a nonzero rate. Dragging the central scene then materially changed the angle of the orbital plane while time controls remained visible. The test exercised the rate adjustment and camera drag separately; it did not prove the clock remains frozen during the drag. Event cards and labeled objects were visible but object selection was not exercised in that sequence.

## Transfer and failure conditions

Keep timestamp, viewpoint and selected identity as separate state. Make any synchronized jump explicit, including the cause and return path. An urban construction archive could let readers choose a month without snapping away from the chosen junction. A weather explainer could invite a view change while a storm step stays paused, with a selected location carrying its name into a side panel. Keep the clock state, play or pause and reset visible even when details collapse on a narrow viewport. Use a chart with labeled static views when perspective adds little. Provide plain links to narrative waypoints and keyboard-accessible time controls. Failure comes from implicit resets, a timestamp with ambiguous units, or an animation that lets visitors confuse movement of the camera with movement of the modeled object. Candidate R05-T25 and R05-A11.


**Sources and credits:** [FF-SRC-0028](../../sources/motion-space/nasa-overview.md) — NASA and Jet Propulsion Laboratory. Research reference only.

## Claim register

| ID | Classification | Claim | Evidence | Limitation |
| --- | --- | --- | --- | --- |
| C01 | PUBLISHER_DOCUMENTED | NASA describes navigable time and links to specific mission event states. | NASA Eyes overview and linked solar system app. | Educational description; data accuracy and implementation not verified. |
| C02 | OBSERVED_VISUAL | Rendered orbital field shares the viewport with a featured-event list and separate time and camera-oriented controls. | Hardware-enabled 1440×864 live simulation initial frame. | One desktop opening view. |
| C03 | OBSERVED_INTERACTION | Pause changed the rate label, Right adjusted the expanded rate, and a later camera drag tilted the orbit display. | Eyes timed frames and UI state log, steps paused, time-step and view-drag. | No independent position measurement, object selection, touch or clock-lock assertion. |
| C04 | PROPOSED_ADAPTATION | Give the visitor independently named world, time and viewpoint states with explicit resets. | Original construction archive and weather examples. | Verify time with camera frozen and camera while time is paused. |
