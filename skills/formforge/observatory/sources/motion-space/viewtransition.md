---
id: FF-SRC-0033
schema_version: 1
kind: source
title: MDN View Transition API guide
summary: MDN distinguishes transitions within the same document from those between documents.
category: documentation
status: active
compatibility: Research reference only. Published or static text evidence.
url: https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API
creator: MDN contributors
purposes:
- OPERATE
- EXPERIENCE
ambition:
- RESTRAINED
- EXPRESSIVE
topics:
- state-transitions
- continuity
- progressive-enhancement
accessed_on: '2026-12-03'
availability: INSPECTED
inspected_material: Publisher material on state-transitions, continuity, progressive-enhancement.
license: Documentation and code examples have their own terms. No sample code reused.
redistribution: REFERENCE_ONLY
relations: {}
evidence:
- kind: source_inspected
  method: Read the primary publisher’s public text and headings via direct HTML extraction
  scope: MDN distinguishes transitions within the same document from those between documents.
  result: PASS
  limitations: Platform documentation, not an installed compatibility check or a demonstrated timing profile.
---

# MDN View Transition API guide

[Primary publisher](https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API)

## Observed in the source

MDN distinguishes transitions within the same document from those between documents. Its guide explains view snapshots and how a named item can maintain visual continuity across a state change.

[Supporting publisher material 1](https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API/Using)

## Transfer to original work

Use shared-element motion to preserve orientation after opening detail. Preserve ordinary navigation, keyboard focus and reduced-motion behavior even when the optional animation is unavailable.

## Limits and rights

Platform documentation, not an installed compatibility check or a demonstrated timing profile. Documentation and code examples have their own terms. No sample code reused.

## Follow-up

Does a shared element make the destination easier to recognize without delaying the data update or focus restoration?
