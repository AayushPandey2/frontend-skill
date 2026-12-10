---
id: FF-STUDY-0008
schema_version: 1
kind: study
title: APG disclosure navigation and focus return
summary: Use a disclosure button for link navigation; distinguish the link tab sequence and Escape return
  from a mobile modal.
category: operational
status: active
compatibility: Public APG example and scoped keyboard sequence. Screen-reader and modal behavior remain
  outside the study.
observations:
- The APG example specifies disclosure buttons with expanded state and an optional arrow-key model.
inferences:
- Require a separate return and background contract for a modal drawer.
purposes:
- OPERATE
- EXPLORE
ambition:
- RESTRAINED
intents:
- EXPLORE
- CREATE
scope:
- COMPONENT
technical_complexity: moderate
visual_complexity: moderate
interaction: Exercised scope in claim register
accessibility: Use named buttons, observable expanded state and normal link tab order.
performance: Instant static navigation remains viable; no timing claims.
relations:
  INSPIRED_BY:
  - FF-SRC-0009
evidence:
- kind: source_inspected
  method: Primary publisher documentation or content
  scope: The APG example specifies disclosure buttons with expanded state and an optional arrow-key model.
  result: PASS
  limitations: Navigation disclosure, independent of overlay dialog support.
- kind: interaction_tested
  method: Public input or exercised navigation
  scope: Space expanded About, Tab reached Overview, and Escape collapsed and returned focus to About
    at both widths.
  result: PASS
  limitations: Initial focus was seeded; Enter outcome unverified; no AT or drawer behavior.
- kind: browser_rendered
  method: Inspection of rendered page or publisher specimen
  scope: The narrow documentation layout places local contents before the example.
  result: PASS
  limitations: Describes documentation ordering rather than a modal menu.
---

# APG disclosure navigation and focus return

**Scope:** Interaction study. Public APG example and scoped keyboard sequence. Screen-reader and modal behavior remain outside the study.

## Decision

Use disclosure navigation when a category reveals ordinary links in the same navigation context. Keep the toggle and destination as separate elements if they have separate purposes. The decision is whether opening changes the interaction context. An overlay that blocks the rest of the page requires a separate modal behavior contract.

## Behavior

The W3C APG example uses button state with ordinary links, and describes optional navigation keys in addition to normal tabbing. The Phase 05 Space/Escape exercise covered one desktop control. Phase 06 seeded focus to About at 1440 and 390 CSS px. Space expanded it, Tab reached Overview, and Escape collapsed the disclosure and returned focus to About. Further Tab reached Admissions and Academics. The injected Enter did not expand in these samples. Child links belong to tab order when visible. Escape is useful from inside a disclosure because an earlier item remains a predictable recovery point. The example's documentation changes from a side contents region to stacked content at narrow width. That responsive observation applies to documentation, independently of any design for a drawer.

## Transfer and failure conditions

Keep the expanded state, group labeling and focus destination invariant. Allow placement, animation and number of groups to vary. For a print archive, a single accordion of collection links can keep chronological reading order; for a venue directory, a distinct modal can open on narrow screens with background inertness and restoration to the menu opener. Use native buttons and links with the disclosure state, or a carefully scoped dialog for the second case. Verify complete Tab and reverse-Tab order, Escape from a child, resize while open, offscreen focus on mobile and a screen-reader pass. A navigation pattern fails if closing hides the element that still owns focus, or if keyboard behavior signals an application menu while the controls remain plain site links. Candidate R05-T06.


**Sources and credits:** [FF-SRC-0009](../../sources/operations/apg.md) — W3C WAI-ARIA Authoring Practices. Research reference only.

## Claim register

| ID | Classification | Claim | Evidence | Limitation |
| --- | --- | --- | --- | --- |
| C01 | PUBLISHER_DOCUMENTED | The APG example specifies disclosure buttons with expanded state and an optional arrow-key model. | W3C APG example keyboard and accessibility specifications. | Navigation disclosure, independent of overlay dialog support. |
| C02 | OBSERVED_INTERACTION | Space expanded About, Tab reached Overview, and Escape collapsed and returned focus to About at both widths. | Phase 06 APG seeded focus and key states, plus narrower Phase 05 observation. | Initial focus was seeded; Enter outcome unverified; no AT or drawer behavior. |
| C03 | OBSERVED_VISUAL | The narrow documentation layout places local contents before the example. | Phase 05 initial 1440 and 390 CSS px renders. | Describes documentation ordering rather than a modal menu. |
| C04 | PROPOSED_ADAPTATION | Require a separate return and background contract for a modal drawer. | Adaptation for a venue directory. | Test actual dialog token, focus containment and restoration in a later fixture. |
