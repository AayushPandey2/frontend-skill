---
id: FF-TECH-0006
schema_version: 1
kind: technique
title: Scroll-linked framed reveal
summary: Map a small scale change to a figure’s view progress while preserving the complete static figure.
category: motion
status: active
compatibility: CSS view timeline for motion. Static figure in unsupported or reduced-motion environments.
entry_type: technique
select_when:
- Readers benefit from paced inspection of a figure.
avoid_when:
- The action or meaning depends on completing an animation.
parameters:
- Subject and scroller, start/end range, transform origin, scale and static state.
responsive: Keep the figure bounded, reserve dimensions and disable animation where it interferes.
purposes:
- EXPERIENCE
- INFORM
- LEARN
ambition:
- EXPRESSIVE
- EXPERIMENTAL
intents:
- CREATE
- REDESIGN
- REFINE
- EXPLORE
- ADAPT
scope:
- SECTION
- SURFACE
technical_complexity: moderate
visual_complexity: moderate
interaction: Scroll-linked enhancement with reversible progress.
accessibility: Never hide information. Honor reduced motion and leave ordinary scroll control intact.
performance: Transform a single image at a time. Measure on target devices.
relations:
  INSPIRED_BY:
  - FF-SRC-0003
  IMPLEMENTED_BY:
  - FF-REC-0004
evidence:
- kind: static_inspection
  method: Editorial review
  scope: Entry selection and adaptation guidance
  result: PASS
  limitations: No live-agent or browser evaluation.
---

# Scroll-linked framed reveal

Choose the figure as the view progress subject and animate the child inside a fixed frame.
Use short travel and make the full meaning available before the animation begins. Reversing
scroll should reverse progress naturally. Treat a one-shot viewport trigger as a different
mechanism. Decide whether an unsupported timeline should degrade to the completed static state
or to no enhancement. Never use a scroll handler just to match a cosmetic enhancement.

## Related knowledge

- INSPIRED_BY [FF-SRC-0003](../../observatory/sources/w3c-view-timelines.md).
- IMPLEMENTED_BY [FF-REC-0004](../../laboratory/scroll-reveal/RECIPE.md).
