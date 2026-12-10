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
select_when:
- People need to triage records, combine filters and operate on a chosen set.
avoid_when:
- A small, stable list benefits from a simpler group with no batch controls.
parameters:
- Base query, facet predicate, selected IDs, hidden selection and recovery focus.
responsive: Preserve the named content and actions at narrow widths. Recheck composition and
  control reach after reflow.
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
accessibility: Use labeled inputs and state text, announce changes, and return focus to an available
  control.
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

Separate matching, visible and selected populations. Compute facet counts from the applicable base query before the facet is applied. Choose and communicate whether selection follows the visible page or persists as records are filtered out. If a batch action covers hidden selections, name that scope before acting. Confirm empty states and undo or clear. Use row link and native control semantics. A roll-up or priority count earns its own region when it has its own eligibility rule and destination.

## Related knowledge

- [FF-STUDY-0003](../../observatory/case-studies/operations/query-owned-counts.md)
- [FF-STUDY-0004](../../observatory/case-studies/operations/table-action-scope.md)
- [FF-STUDY-0006](../../observatory/case-studies/operations/lifecycle-and-review.md)
- [FF-STUDY-0007](../../observatory/case-studies/operations/task-action-signals.md)
