---
id: FF-STUDY-0027
schema_version: 1
kind: study
title: Codrops Sticky Grid Scroll and assigning a purpose to each stage
summary: Separate entry, expansion, textual focus and settling, with scroll reversal that preserves a
  place in the chapter.
category: expressive
status: active
compatibility: Public demonstration at sampled scroll positions and author's technical breakdown. Exact
  timeline, easing and keyboard behavior not audited.
observations:
- The author describes twelve images, named stages and the use of GSAP, ScrollTrigger and Lenis.
inferences:
- Design each stage around a different narrative job and release visual pinning when content needs flow.
purposes:
- EXPERIENCE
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
accessibility: Keep text in flow and provide a readable static sequence; remove pinning when access or
  fit degrades.
performance: No measured frame rate or scroll latency.
relations:
  INSPIRED_BY:
  - FF-SRC-0031
evidence:
- kind: source_inspected
  method: Scoped inspection as recorded for those claims
  scope: Claim register C01, C02
  result: PASS
  limitations: See the individual claim limitations.
- kind: browser_rendered
  method: Scoped inspection as recorded for those claims
  scope: Claim register C03, C05
  result: PASS
  limitations: See the individual claim limitations.
- kind: interaction_tested
  method: Public input or exercised navigation
  scope: Returning from 3,000 to 1,200px produced a visually similar sparse image state.
  result: PASS
  limitations: One direction reversal; wheel kinetics and accessibility coverage remain open.
---

# Codrops Sticky Grid Scroll and assigning a purpose to each stage

**Scope:** Interaction study. Public demonstration at sampled scroll positions and author's technical breakdown. Exact timeline, easing and keyboard behavior not audited.

## Decision

Use a pinned or sticky chapter when one media group changes explanatory role as the reader moves. Script the shift in attention first. A background can provide entry, isolated objects can introduce a system, the text can then take focus, and the final frame can return material to a supporting role.

## Demonstration anatomy

Theo Plawinski documents a sticky stage, twelve images and separate stages of entry, expansion, textual focus and settling. He identifies GSAP, ScrollTrigger and Lenis in the breakdown. His illustrated timeline allocates roughly the first 45% to entry, the next 45% to expansion, then two shorter intervals to text focus and final settling. The published HTML and CSS example places content independently of a list-based gallery under a sticky wrapper. These are facts about the tutorial, separate from the observed pixel-offset stages. In the recovered demo the opening image fills the field. Near scrollY 600px it has given way to white space and a centered large title under a residual image band. Near 1,200px a sparse set of small flower photographs surrounds the title. The 2,000px sample shows more and larger images around the central type. A 3,000px frame leaves readable text space among a peripheral image arrangement. Returning to 1,200px restores a visibly similar sparse arrangement. These are sampled positions with instant scroll input and a wait for rendering. At 390px, with either reduced motion setting, the demo still moves from the initial image to a heading with dispersed and later grouped images. The narrow geometry is more vertical, with a smaller title. This establishes changing visual states under the preference; it does not establish whether easing or interpolation differs.

## Motion card

- **Purpose and trigger.** Shift from an environmental opener to a discrete collection, then to a reading stage. Author documents scroll as the trigger.
- **Targets and states.** Image field, heading and text use separate roles. Keep reading order native while image geometry changes around the type. The sampled positions above illustrate progression and one reversal.
- **Timing and interaction.** No measured duration, easing, interruption or reduced-motion guarantees. Scroll speed and any smoothing can change the visible transition. Keep scrolling, keys and browser back independent of animation; a user must be able to skip the chapter.
- **Original alternatives.** Native sticky layout with optional progress enhancement for a short station survey; sequential blocks and full text for a compact museum interpretive plate. For motion off, use the same chapter content and a still comparison. For short heights, release the sticky stage to normal flow if the text cannot fit. Verify reverse entry from below, recovery after resize and missed media. Candidate R05-T28 and R05-A08.


**Sources and credits:** [FF-SRC-0031](../../sources/motion-space/codrops-grid.md) — Theo Plawinski, published by Codrops. Research reference only.

## Claim register

| ID | Classification | Claim | Evidence | Limitation |
| --- | --- | --- | --- | --- |
| C01 | PUBLISHER_DOCUMENTED | The author describes twelve images, named stages and the use of GSAP, ScrollTrigger and Lenis. | Codrops tutorial and publisher demo credit. | No API copy or runtime dependency audit. |
| C02 | SOURCE_VERIFIED | The published sample keeps the content block and image list separate under a sticky wrapper. | Inspected Codrops technical article HTML and CSS examples. | Author tutorial excerpt, without a verified live bundle or engine. |
| C03 | OBSERVED_MOTION | The large opening image yields to a sparse arrangement, expands around the title and gives space to text farther down. | Desktop demo paint frames at scrollY 0, 600, 1,200, 2,000 and 3,000. | Discrete sampled states, no exact durations or easing. |
| C04 | OBSERVED_INTERACTION | Returning from 3,000 to 1,200px produced a visually similar sparse image state. | Desktop demo paint frames s1 and s4. | One direction reversal; wheel kinetics and accessibility coverage remain open. |
| C05 | OBSERVED_MOTION | Narrow samples still produced different image arrangements under both reduced-motion preference states. | Matched 390×844 scroll positions with computed preference recorded. | Intermediate animation and preference-specific easing not determined. |
| C06 | PROPOSED_ADAPTATION | Design each stage around a different narrative job and release visual pinning when content needs flow. | Static and enhanced original chapter proposals. | Test short height, motion preference and navigation. |
