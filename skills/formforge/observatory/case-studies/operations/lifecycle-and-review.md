---
id: FF-STUDY-0006
schema_version: 1
kind: study
title: Sentry lifecycle and review populations
summary: Expose review work as a subset of unresolved work and distinguish recurrence from lifecycle and
  forecast-based escalation.
category: operational
status: active
compatibility: Publisher workflow documentation. Authenticated filters and triage behavior unverified.
observations:
- For Review is a subset of Unresolved, and regression refers to recurrence after resolution.
inferences:
- Keep lifecycle, review eligibility and history queryable as separate fields.
purposes:
- OPERATE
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
accessibility: Use textual state and reason, with overlapping view populations explained.
performance: No production queue or notification latency claims.
relations:
  INSPIRED_BY:
  - FF-SRC-0007
evidence:
- kind: source_inspected
  method: Scoped inspection as recorded for those claims
  scope: Claim register C01, C02
  result: PASS
  limitations: See the individual claim limitations.
---

# Sentry lifecycle and review populations

**Scope:** Documented mechanism study. Publisher workflow documentation. Authenticated filters and triage behavior unverified.

## Decision

Model lifecycle and review separately when both drive work, with review membership constrained by lifecycle where the workflow requires it. The state tells visitors whether an issue is open or closed. The review lens tells them which records need judgment now. Treat recurrence as context with a history, so it can explain a current obligation without being confused with a mutually exclusive state.

## Population model

Sentry describes For Review within Unresolved. Regression is tied to a previously resolved issue that recurs. Sentry also describes escalation of previously archived issues when event volume increases beyond expectations. These can inform attention without supporting an arithmetic sum across the views. Separate lifecycle grouping from the attention lens in the controls, and keep evidence of recurrence or escalation beside the row it explains.

```text
Unresolved ───────┬──── For review (overlapping work lens)
                  └──── Other unresolved work

History ── previously resolved ── new occurrence ── reason to re-examine
```

**Original analytical reconstruction — not an official source design.**

## Transfer and failure conditions

Use a lifecycle field, a review eligibility predicate and a historical reason record. A moderation queue can treat appeals due this week as a review lens while preserving each case's lifecycle. A quality lab can surface returned failures with the prior resolution date. Keep the lifecycle stable in archive and detail views and allow the attention rule to vary by role or saved query. On narrow widths render lifecycle first and append one plainly worded reason when relevant. A dedicated review summary is justified if it opens assigned work or answers an independent time-sensitive question. Add one text description of overlap near the controls and keep keyboard access to reasons. The design fails if views imply an exclusive partition or every row gets so many equal-weight badges that priority disappears. Candidate R05-T04.


**Sources and credits:** [FF-SRC-0007](../../sources/operations/sentry.md) — Sentry. Research reference only.

## Claim register

| ID | Classification | Claim | Evidence | Limitation |
| --- | --- | --- | --- | --- |
| C01 | PUBLISHER_DOCUMENTED | For Review is a subset of Unresolved, and regression refers to recurrence after resolution. | Sentry product documentation on issues. | No authenticated sample or complete state-transition audit. |
| C02 | PUBLISHER_DOCUMENTED | Escalating issues include previously archived work exceeding expected event volume. | Sentry issue workflow description. | Precise eligibility and thresholds are outside this study. |
| C03 | PROPOSED_ADAPTATION | Keep lifecycle, review eligibility and history queryable as separate fields. | Original model above. | Test intersecting populations and named counts against fixtures. |
