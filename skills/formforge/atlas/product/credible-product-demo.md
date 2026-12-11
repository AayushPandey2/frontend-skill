---
id: FF-TECH-0003
schema_version: 1
kind: technique
title: Credible product demonstration
summary: Use a populated example of one workflow to make a product’s value legible.
category: product
status: active
compatibility: Works with native HTML and CSS. Integrate with approved project tokens.
entry_type: technique
taste_theme: "T01 — Swiss Precision Editorial"
select_when:
- The visitor needs to understand a concrete product action.
avoid_when:
- The fixture may expose personal, proprietary or unapproved data.
parameters:
- 'Fixed: The representative task, real vocabulary and populated outcome stay together.'
- 'Variable: Vary the specimen crop, track spans and one emphasis color.'
- 'Fallback: Use a labeled static specimen and visible outcome text.'
responsive: "At 390px stack the record and its properties. At 1440px align the example and proof to a shared modular edge."
purposes:
- PERSUADE
- INFORM
ambition:
- RESTRAINED
- EXPRESSIVE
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
interaction: A static example works. Label controls only when they actually work.
accessibility: "Describe essential information as accessible text. Meet WCAG 2.2 AA for the actual colors and controls. Retain visible focus and a settled state under reduced motion."
performance: Avoid packaging a whole application for a single visual demonstration.
relations:
  INSPIRED_BY:
  - FF-STUDY-0002
  COMPLEMENTS:
  - FF-TECH-0004
evidence:
- kind: static_inspection
  method: Editorial review
  scope: Entry selection and adaptation guidance
  result: PASS
  limitations: No live-agent or browser evaluation.
---

# Credible product demonstration

## Taste Signature

Set the populated example in a Swiss editorial register with neutral stock, a quiet grotesque
hierarchy and a cobalt datum for the outcome.

## Mechanism

Pick a record with a reason to act, a visible state and a plausible result. Show only
surrounding detail that clarifies that decision. Use original illustrative records with honest
labels, or approved anonymized data. Explain the consequence of the action near the example
rather than relying on labels in a compressed screenshot. If the fixture is static, keep
the interface semantic and leave simulated controls out of the keyboard order.

## Related knowledge

- INSPIRED_BY [FF-STUDY-0002](../../observatory/case-studies/linear-home.md).
- COMPLEMENTS [FF-TECH-0004](controlled-density.md).
