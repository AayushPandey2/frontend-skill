---
id: FF-STUDY-0028
schema_version: 1
kind: study
title: React Bits and preserving item identity in moving galleries
summary: Treat stack order or visual curvature as presentation over stable item IDs and provide an explicit
  alternate path to each item.
category: expressive
status: active
compatibility: Public motion component documentation and preview. Input parity and interruption remain
  unverified.
observations:
- React Bits describes a stack with timed or gesture-driven movement and visible preview options for autoplay
  and click behavior.
inferences:
- Resolve all inputs against stable item IDs before animating and preserve a complete static list.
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
accessibility: Provide button controls, stable names and an equivalent ordered list.
performance: Animation cost and supported devices unmeasured.
relations:
  INSPIRED_BY:
  - FF-SRC-0034
evidence:
- kind: source_inspected
  method: Scoped inspection as recorded for those claims
  scope: Claim register C01, C02
  result: PASS
  limitations: See the individual claim limitations.
---

# React Bits and preserving item identity in moving galleries

**Scope:** Documented mechanism study. Public motion component documentation and preview. Input parity and interruption remain unverified.

## Decision

Choose a moving stack when the active item has editorial focus and the group is small enough to understand without seeing every item at once. Use curved browsing only where adjacency or continuity is useful and conventional direct lookup remains available. Long collection tasks need an indexed or searchable surface.

## Mechanism and motion card

React Bits documents a layered stack and describes timed or fling-driven movement. Its public stack preview exposes controls for autoplay, pause on hover and sending an item to the back on click. These permit the design to discuss triggers and alternative layouts. They do not establish full input or animation behavior. Curved galleries introduce a separate camera or positional role, so active item identity must remain stable even if cards visually cross or bend. Publicly usable examples and source reuse have different rights; the repository's license includes redistribution restrictions.

- **Purpose and states.** Use active focus, transition and settled focus as three semantic states. Associate caption, action and thumbnail indicator with the stable item ID. Keep both outgoing and incoming cards from competing as active destinations.
- **Trigger and interruption.** For an original component, Next and Previous or a named thumbnail chooses an ID; a swipe may request the same transition. Treat another input as a new destination and preserve the focus target when visual movement is shortened. Provide Pause for automatic movement or opt out of autoplay entirely. Timing, easing and interruption behavior are proposed.
- **Static and responsive.** A plain list shows all work, a reduced-motion version updates the selection directly and mobile uses predictable touch targets. A stack of three conservation alerts may work as a glanceable tour before a full record list. A sculpture archive may use a linear strip to show adjacent variants and a direct list to reveal each title. CSS stacking over DOM elements preserves names. Canvas curvature adds implementation and parity costs and warrants separate validation. Candidate R05-T31; compare R05-T32 rights limitations.


**Sources and credits:** [FF-SRC-0034](../../sources/motion-space/reactbits.md) — React Bits. Research reference only.

## Claim register

| ID | Classification | Claim | Evidence | Limitation |
| --- | --- | --- | --- | --- |
| C01 | PUBLISHER_DOCUMENTED | React Bits describes a stack with timed or gesture-driven movement and visible preview options for autoplay and click behavior. | Public Stack documentation and preview text. | No verified interruption, focus handling or end-to-end gesture path. |
| C02 | PUBLISHER_DOCUMENTED | Repository terms add restrictions to redistribution. | React Bits license and Phase 05 scoped rights review. | Research does not clear a component or paid variant for reuse. |
| C03 | PROPOSED_ADAPTATION | Resolve all inputs against stable item IDs before animating and preserve a complete static list. | Original stack and sculpture archive models. | Exercise interruption, focus, touch, Pause and fallback. |
