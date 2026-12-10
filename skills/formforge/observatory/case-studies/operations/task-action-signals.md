---
id: FF-STUDY-0007
schema_version: 1
kind: study
title: GOV.UK task lists and actionable-state emphasis
summary: Use plain completion text and reserve a strong status signal for a task that still requires action.
category: operational
status: active
compatibility: GOV.UK task-list examples and tag guidance. No screen-reader or end-to-end service audit.
observations:
- Tag guidance describes a sentence-case treatment and task-list examples pair status with each labeled
  task.
inferences:
- Reserve strongest surface emphasis for a task state requiring attention while retaining text for every
  state.
purposes:
- OPERATE
- LEARN
ambition:
- RESTRAINED
intents:
- EXPLORE
- CREATE
scope:
- COMPONENT
technical_complexity: moderate
visual_complexity: moderate
interaction: Live behavior unverified beyond declared study scope
accessibility: Keep status attached to the task and available independently of color.
performance: No performance measurement.
relations:
  INSPIRED_BY:
  - FF-SRC-0008
evidence:
- kind: source_inspected
  method: Scoped inspection as recorded for those claims
  scope: Claim register C01, C02
  result: PASS
  limitations: See the individual claim limitations.
---

# GOV.UK task lists and actionable-state emphasis

**Scope:** Documented mechanism study. GOV.UK task-list examples and tag guidance. No screen-reader or end-to-end service audit.

## Decision

For a multi-step intake where people return to finish outstanding work, give each row one readable status. Keep completion quiet and give the scarce strongest emphasis to what calls for action. Use a different structure for a strictly ordered process if visitors cannot choose any next task.

## Composition and state

GOV.UK's change history describes moving tags to sentence case and using plain completed treatment while emphasizing tasks that need work. The task-list component shows a row name paired with status and, where useful, a hint. The published HTML example connects the task link to status through `aria-describedby`, with both hint and status IDs when both apply. The row label carries the destination while the status qualifies it. At macro scale the list is a map of obligations. At meso scale the two roles repeat row by row. At micro scale case and surface weight distinguish urgency without changing the status vocabulary. The color lesson is selective emphasis; this study supplies no official color values or sampled contrast measurements.

Keep name, status and actionable destination connected. Vary optional hint, grouping and emphasis. On a narrow permit application the status may wrap below the task name if users can still identify the association. In a home-care checklist, distinguish applicable future steps from forms that currently require input, using explicit language and a single priority cue. Use semantic list rows and link descriptions that communicate status. A sequential tax workflow could instead show one next step and the completed trail. The pattern fails when every state gets a saturated badge, a completed row looks more urgent than an unfinished row, or color alone carries state. Candidate R05-T05.


**Sources and credits:** [FF-SRC-0008](../../sources/operations/govuk.md) — Government Digital Service. Research reference only.

## Claim register

| ID | Classification | Claim | Evidence | Limitation |
| --- | --- | --- | --- | --- |
| C01 | PUBLISHER_DOCUMENTED | Tag guidance describes a sentence-case treatment and task-list examples pair status with each labeled task. | GOV.UK Design System Tag and Task list guidance. | Source choices do not establish perception or return-to-task speed. |
| C02 | SOURCE_VERIFIED | In the published component HTML, the task link references status and any present hint through `aria-describedby`. | GOV.UK task-list guidance, inspected example markup. | Verifies the published specimen only, with no screen-reader result. |
| C03 | PROPOSED_ADAPTATION | Reserve strongest surface emphasis for a task state requiring attention while retaining text for every state. | Original permit-intake and care examples. | Verify narrow wrapping, keyboard order and task-plus-status announcements. |
