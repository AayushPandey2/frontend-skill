---
id: FF-STUDY-0015
schema_version: 1
kind: study
title: Miranda’s Paper Portfolio and artifact-led navigation
summary: Use artifact vocabulary to organize projects, credits and edition rhythm; give the opening motion
  a readable settled state.
category: expressive
status: active
compatibility: Portfolio renders and five Phase 05 zero-scroll frames. Gesture parity and full journey
  remain unverified.
observations:
- The settled visual vocabulary includes a masthead, feature imagery and dense secondary blocks.
inferences:
- Provide a static index and use entrance motion only to make the artifact's role legible.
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
accessibility: Provide an ordinary work index, usable links and a settled reduced-motion state.
performance: No engine profiling or validated timing curve.
relations:
  INSPIRED_BY:
  - FF-SRC-0019
evidence:
- kind: browser_rendered
  method: Scoped inspection as recorded for those claims
  scope: Claim register C01, C02, C03
  result: PASS
  limitations: See the individual claim limitations.
- kind: source_inspected
  method: Primary publisher documentation or content
  scope: The portfolio labels the sideways drag invitation and presents project blurbs.
  result: PASS
  limitations: Presence of instructions does not establish drag or keyboard behavior.
---

# Miranda’s Paper Portfolio and artifact-led navigation

**Scope:** Visual composition study. Portfolio renders and five Phase 05 zero-scroll frames. Gesture parity and full journey remain unverified.

## Decision

Choose an artifact as the organizing metaphor when it already has obvious content roles. A portfolio can borrow the idea of an edition, headline, credit and feature without borrowing the underlying newspaper appearance. The metaphor is valuable only while visitors can still find and open work.

## Anatomy

Niccolò Miranda puts short project stories beside a compact work invitation, then gives the name a very large masthead role. The sequence resembles entering a curated issue before settling on a feature. At meso scale image and short project abstract work as a repeatable module. At micro scale edition labels, credits and navigation cues support hierarchy without needing masthead scale. The site text invites sideways drag for the selected work region. That is evidence of the cue, separate from gesture behavior. Phase 06 narrow frames show the masthead followed by a portrait and display lines, already in aligned order. A separate direct visit to the AvroKO route revealed project-specific imagery, credit and a labeled return link. This establishes route identity without testing project card keyboard access.

Five inherited frames at zero scroll show upward motion, rotation and a final more aligned sheet. Phase 06 recaptured the sequence at desktop width. Matching 390px runs with motion preference off and on both showed a stable masthead in the sampled window. No preference-specific causation follows from the narrow observation. These are timed entrance frames. The observed progression establishes neither scroll binding nor easing. In an original experience, keep a usable content tree from the first frame. Use motion to establish that the artifact has arrived and settled. Allow immediate action and an equivalent still for short screens and reduced motion.

## Transfer

A scientific field journal opens with an indexed season and four logged observations, then gives one specimen a full-width spread. Plain accession links precede narrative notes on mobile. A repair manual opens with a schematic and symptom index, uses step labels and mono IDs, and leaves the current procedure visibly selected. Both can use straight flow and separately controlled presentation layers. Keep artifact roles and the archive route invariant. Vary density, media, accent surfaces and entry animation. Failure comes from ornamental period cues that add no organization, tiny secondary copy, or a visually dominant masthead that pushes the work index out of reach. Candidate R05-T16; entrance staging informs R05-A08.


**Sources and credits:** [FF-SRC-0019](../../sources/editorial-type/miranda.md) — Niccolò Miranda. Research reference only.

## Claim register

| ID | Classification | Claim | Evidence | Limitation |
| --- | --- | --- | --- | --- |
| C01 | OBSERVED_VISUAL | The settled visual vocabulary includes a masthead, feature imagery and dense secondary blocks. | Phase 05 captures at selected desktop and narrow states. | Width and timing differ; no formal breakpoint claim. |
| C02 | OBSERVED_VISUAL | A narrow run stacks masthead, portrait and role text, and a separate project route shows project-specific credits and a return affordance. | Phase 06 390px opening and desktop AvroKO route. | Direct navigation; no tested route control or keyboard journey. |
| C03 | OBSERVED_MOTION | The sheet moved upward, rotated and filled more of the frame across five zero-scroll samples. | Phase 05 desktop captures and Phase 06 desktop repeat, about 0.2 to 5.3 s after navigation. | Trigger implementation, easing and reduced-motion behavior outside this evidence. |
| C04 | PUBLISHER_DOCUMENTED | The portfolio labels the sideways drag invitation and presents project blurbs. | Public portfolio text. | Presence of instructions does not establish drag or keyboard behavior. |
| C05 | PROPOSED_ADAPTATION | Provide a static index and use entrance motion only to make the artifact's role legible. | Original field journal and repair manual directions. | Verify keyboard, motion preference, and usability before animation finishes. |
