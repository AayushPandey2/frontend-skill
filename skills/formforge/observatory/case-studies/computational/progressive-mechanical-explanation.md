---
id: FF-STUDY-0030
schema_version: 1
kind: study
title: Mechanical Watch and progressive causal assembly
summary: Isolate one relationship at a time, then carry its visual landmarks into the functioning whole.
category: expressive
status: active
compatibility: Live article and a single exercised spring control. Viewpoint changes, gear ratios and
  assistive technology remain unverified.
observations:
- The article builds an explanation from mechanical elements and their relationships to the assembled
  movement.
inferences:
- Allow one causal variable per stage and carry orientation landmarks forward.
purposes:
- LEARN
- INFORM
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
accessibility: Provide a labeled static sequence and text description of what each control changes.
performance: No graphics timing or resource measurement.
relations:
  INSPIRED_BY:
  - FF-SRC-0038
evidence:
- kind: source_inspected
  method: Primary publisher documentation or content
  scope: The article builds an explanation from mechanical elements and their relationships to the assembled
    movement.
  result: PASS
  limitations: Technical claims about the author's original implementation not inferred.
- kind: browser_rendered
  method: Inspection of rendered page or publisher specimen
  scope: Sampled article frames show the introductory watch, a gear group and an isolated spring with
    visible control affordance.
  result: PASS
  limitations: The presence of controls does not verify their behavior or accessibility.
- kind: interaction_tested
  method: Public input or exercised navigation
  scope: A spring slider drag visibly displaced its thumb and release returned it near midpoint.
  result: PASS
  limitations: The initial spring geometry was still loading; no winding amplitude, easing or gear ratio
    measured.
---

# Mechanical Watch and progressive causal assembly

**Scope:** Interaction study. Live article and a single exercised spring control. Viewpoint changes, gear ratios and assistive technology remain unverified.

## Decision

Use decomposition when a reader must understand why a thing works. Teach the smallest motion or dependency first, then reuse the same axes, landmark or color role when another part arrives. Illustration should make causes observable before a viewer is asked to experiment.

## Article and objects

Bartosz Ciechanowski moves through mainspring and gears to the movement. Rendered desktop frames recover an introductory watch, a small isolated gear group and an isolated wound spring. Diagrams sit inside the prose sequence at the point where their relationships matter. At the isolated spring, a rightward drag displaced the red thumb and the geometry was visible while held. After release the thumb was back near its starting midpoint and the spring was shown in a different pose. A separate pointer trial on the opening object did not establish a reliable viewpoint-control outcome. A visible mechanism and control can be analyzed for explanatory sequencing independently of any claims about articulation, slider response or semantic labeling.

Keep part names, color-to-role mapping, direction and axis of comparison stable. Let magnification, angle, subassembly and the number of movable parts vary. Begin with the intact unit so the visitor knows what is being explained. Isolate one cause, let a single control vary it, then reinsert it and preserve an anchored part across the change of view. A 2D cutaway can teach flow in a valved pump using numbered planes. For a keyboard mechanism adjust actuator distance while keeping the switch axis stable. Choose SVG when layer order and simple geometry are sufficient, and add 3D only where occlusion or viewpoint contributes an answer. On small screens make diagram, causal sentence and input a contiguous group. Avoid a multi-variable cockpit before the reader has a reason to adjust each input. Candidate R05-T35 and R05-A03.


**Sources and credits:** [FF-SRC-0038](../../sources/computational-data/designingdiagram.md) — Bartosz Ciechanowski. Research reference only.

## Claim register

| ID | Classification | Claim | Evidence | Limitation |
| --- | --- | --- | --- | --- |
| C01 | PUBLISHER_DOCUMENTED | The article builds an explanation from mechanical elements and their relationships to the assembled movement. | Mechanical Watch, mainspring and gear progression. | Technical claims about the author's original implementation not inferred. |
| C02 | OBSERVED_VISUAL | Sampled article frames show the introductory watch, a gear group and an isolated spring with visible control affordance. | Live 1440×864 paint frames near scrollY 600, 1,200 and 3,000. | The presence of controls does not verify their behavior or accessibility. |
| C03 | OBSERVED_INTERACTION | A spring slider drag visibly displaced its thumb and release returned it near midpoint. | Desktop spring samples at scrollY 3,000, before, held and 0.9 s after release. | The initial spring geometry was still loading; no winding amplitude, easing or gear ratio measured. |
| C04 | PROPOSED_ADAPTATION | Allow one causal variable per stage and carry orientation landmarks forward. | Original pump and switch examples. | Verify keyboard control, value and consequence text, and static equivalent. |
