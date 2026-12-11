---
id: FF-TECH-0022
schema_version: 1
kind: technique
title: Disclosure variants
summary: Choose inline detail, a navigable destination or a dialog from task scope and focus
  ownership.
category: components
status: active
compatibility: Adapt to approved project patterns and assets. Keep a text and native fallback.
entry_type: component
taste_theme: "T01 — Swiss Precision Editorial"
select_when:
- A collection or queue needs optional detail while preserving a predictable interaction contract.
avoid_when:
- A generic click target would obscure whether it opens details, changes view or leaves the
  current context.
parameters:
- 'Fixed: The trigger retains its accessible name and a clear return target.'
- 'Variable: Select native disclosure, link or dialog according to task scope and focus ownership.'
- 'Fallback: Use a full in-flow detail or a named link when enhancement is unnecessary or unavailable.'
responsive: "At 390px favor an inline reading sequence or a deliberate full-width dialog. At 1440px keep inline detail aligned to its owner’s column."
purposes:
- OPERATE
- EXPLORE
- LEARN
ambition:
- PRESERVE
- RESTRAINED
intents:
- CREATE
- REDESIGN
- REFINE
- ADAPT
scope:
- COMPONENT
- SECTION
- SURFACE
technical_complexity: moderate
visual_complexity: moderate
interaction: Preserve existing behavior and supply an explicit static or native path.
accessibility: "Expose a visible label, native name and state, and a reachable alternate path. Meet WCAG 2.2 AA for the actual colors and controls. Retain visible focus and a settled state under reduced motion."
performance: Prefer the smallest existing component that meets the interaction contract.
relations:
  INSPIRED_BY:
  - FF-STUDY-0008
  - FF-STUDY-0028
  IMPLEMENTED_BY:
  - FF-REC-0002
evidence:
- kind: static_inspection
  method: Reviewed source studies and local implementation constraints
  scope: Selection, adaptation, and fallback rules
  result: PASS
  limitations: Check the linked implementation or phase report for exercised rendering and behavior.
---

# Disclosure variants

## Taste Signature

Use a thin modular rule and an ordinary grotesque heading to make disclosure boundaries clear.

## Mechanism

Use native disclosure for supplementary detail in place and a plain link for a durable destination. Choose a dialog only when work must temporarily own focus and has a defined return target. Keep content IDs stable across active states or alternate gallery paths. Test activation, Escape where the pattern uses it, reverse Tab, narrow controls, and the case where the original target is gone.

## Related knowledge

- [FF-STUDY-0008](../../observatory/case-studies/operations/disclosure-navigation.md)
- [FF-STUDY-0028](../../observatory/case-studies/motion/layered-collection-identity.md)
- [FF-REC-0002](../../laboratory/operational-queue/RECIPE.md)
