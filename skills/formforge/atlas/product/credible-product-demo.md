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
select_when:
- The visitor needs to understand a concrete product action.
avoid_when:
- The fixture may expose personal, proprietary or unapproved data.
parameters:
- Task narrative, representative states, labels and provenance.
responsive: Retain the task title and outcome on narrow screens. Stack properties below the main record.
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
accessibility: Describe essential information as accessible text.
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

Pick a record with a reason to act, a visible state and a plausible result. Show only
surrounding detail that clarifies that decision. Use original illustrative records with honest
labels, or approved anonymized data. Explain the consequence of the action near the example
rather than relying on labels in a compressed screenshot. If the fixture is static, keep
the interface semantic and leave simulated controls out of the keyboard order.

## Related knowledge

- INSPIRED_BY [FF-STUDY-0002](../../observatory/case-studies/linear-home.md).
- COMPLEMENTS [FF-TECH-0004](controlled-density.md).
