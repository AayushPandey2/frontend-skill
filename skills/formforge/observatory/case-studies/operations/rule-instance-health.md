---
id: FF-STUDY-0005
schema_version: 1
kind: study
title: Grafana alert rule health and instance drill-down
summary: Treat rule roll-up, evaluation health and per-instance alert state as separate questions connected
  by drill-down.
category: operational
status: active
compatibility: Grafana Labs monitoring documentation. Application navigation and configuration-specific
  timing unverified.
observations:
- Grafana describes rule roll-up and rule health separately from per-instance state.
inferences:
- Make an exception reason route directly to matching instances or evaluation evidence.
purposes:
- OPERATE
- INFORM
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
accessibility: Label the owning entity and exception reason and keep drill-down reachable by keyboard.
performance: No throughput or incident-response outcomes measured.
relations:
  INSPIRED_BY:
  - FF-SRC-0006
evidence:
- kind: source_inspected
  method: Primary publisher documentation or content
  scope: Grafana describes rule roll-up and rule health separately from per-instance state.
  result: PASS
  limitations: Configuration drives exceptional outcomes and the source scope is Grafana alerting.
---

# Grafana alert rule health and instance drill-down

**Scope:** Documented mechanism study. Grafana Labs monitoring documentation. Application navigation and configuration-specific timing unverified.

## Decision

When an operator needs to answer both "can I trust the evaluation?" and "what is affected?", put evaluation health on the rule and expose actionable instances under it. A summary earns its space when it exposes rule exceptions or coverage across rules. A count of the same firing rows adds little.

## State and hierarchy

Grafana's monitoring material distinguishes rule state and health from instance results. A single rule can produce separate evaluations for different labeled series. Evaluation failure and lack of data carry different meanings from a measured threshold breach. Grafana documents configurable handling for no-data and error outcomes; the resulting display is conditional on policy. The documented rule state reflects the worst instance state in its rule-status view. The rule details expose an Instances tab and searching by instance labels. A firing roll-up does not imply that every series is firing. A normal-looking measurement state cannot establish data coverage by itself.

```text
Rule "Probe flow" ── worst instance: exceeded
                    ├── evaluation health / last successful evaluation
                    ├── Station west ── exceeded ── inspect reading
                    ├── Station east ── pending ── see elapsed window
                    └── Station north ── unavailable ── inspect source
```

**Original analytical reconstruction — not an official source design.**

## Transfer and failure conditions

Freeze the owning entity, evaluation timestamp and link from reason to concrete evidence. Vary roll-up policy, number of instances and detail density. In an inspection fleet, a device group shows which probe feed is missing before the technician opens the affected device. In a compiler dashboard, a rule groups failing targets while source health flags incomplete run artifacts. Use a nested disclosure when there are few children or link to a filtered instance table for large groups. On narrow screens keep the reason and drill-down beside the rule label, and let details wrap as a separate row. Include text for every exception and preserve anchor or return position after exit. The approach fails when unmeasured, degraded and healthy become indistinguishable or when an aggregate cannot be explained by its children. Candidate R05-T03.


**Sources and credits:** [FF-SRC-0006](../../sources/operations/grafana.md) — Grafana Labs. Research reference only.

## Claim register

| ID | Classification | Claim | Evidence | Limitation |
| --- | --- | --- | --- | --- |
| C01 | PUBLISHER_DOCUMENTED | Grafana describes rule roll-up and rule health separately from per-instance state. | Grafana monitoring guide and evaluation documentation. | Configuration drives exceptional outcomes and the source scope is Grafana alerting. |
| C02 | PROPOSED_ADAPTATION | Make an exception reason route directly to matching instances or evaluation evidence. | Original hierarchy above. | Validate partial coverage, mixed states and failure policy on fixture data. |
