---
id: FF-TECH-0021
schema_version: 1
kind: technique
title: Query-owned queue
summary: Derive count labels from the named query cohort and selection from stable record IDs.
category: components
status: active
compatibility: Adapt to approved project patterns and assets. Keep a text and native fallback.
entry_type: component
taste_theme: "T05 — Dark Telemetry & Command Deck"
select_when:
- People need to triage records, combine filters and operate on a chosen set.
avoid_when:
- A small, stable list benefits from a simpler group with no batch controls.
parameters:
- 'Fixed: The base query, facet population, stable IDs and recovery action stay explicit.'
- 'Variable: Choose the facet windows and how hidden selection is surfaced.'
- 'Fallback: Keep a native filtered list with named counts and a clear recovery path.'
responsive: "At 390px group the query and each record before optional details. At 1440px align query-owned facets and action columns with the record list."
purposes:
- OPERATE
- INFORM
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
accessibility: "Use labeled inputs and state text, announce changes, and return focus to an available control. Meet WCAG 2.2 AA for the actual colors and controls. Retain visible focus and a settled state under reduced motion."
performance: Reuse the data model and derive display counts. Measure added requests or recomputation
  on actual data.
relations:
  INSPIRED_BY:
  - FF-STUDY-0003
  - FF-STUDY-0004
  - FF-STUDY-0006
  - FF-STUDY-0007
evidence:
- kind: static_inspection
  method: Reviewed source studies and local implementation constraints
  scope: Selection, adaptation, and fallback rules
  result: PASS
  limitations: Check the linked implementation or phase report for exercised rendering and behavior.
---

# Query-owned queue

## Taste Signature

Place the queue on obsidian with dim hairlines, tabular counts and one bright focus token.

## Mechanism

Separate matching, visible and selected populations. Compute facet counts from the applicable base query before the facet is applied. Choose and communicate whether selection follows the visible page or persists as records are filtered out. If a batch action covers hidden selections, name that scope before acting. Confirm empty states and undo or clear. Use row link and native control semantics. A roll-up or priority count earns its own region when it has its own eligibility rule and destination.

## Related knowledge

- [FF-STUDY-0003](../../observatory/case-studies/operations/query-owned-counts.md)
- [FF-STUDY-0004](../../observatory/case-studies/operations/table-action-scope.md)
- [FF-STUDY-0006](../../observatory/case-studies/operations/lifecycle-and-review.md)
- [FF-STUDY-0007](../../observatory/case-studies/operations/task-action-signals.md)
