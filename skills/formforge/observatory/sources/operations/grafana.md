---
id: FF-SRC-0006
schema_version: 1
kind: source
title: Grafana rule and instance state
summary: The documentation distinguishes evaluation outcomes at rule level from state per alert instance.
category: documentation
status: active
compatibility: Research reference only. Published or static text evidence.
url: https://grafana.com/docs/grafana/latest/alerting/monitor-status/view-alert-state/
creator: Grafana Labs
purposes:
- OPERATE
- INFORM
ambition:
- PRESERVE
- RESTRAINED
topics:
- incident-triage
- state-model
- aggregation
accessed_on: '2026-12-03'
availability: INSPECTED
inspected_material: Publisher material on incident-triage, state-model, aggregation.
license: Research text only. Product UI and distribution rights for captured media were not established.
redistribution: REFERENCE_ONLY
relations: {}
evidence:
- kind: source_inspected
  method: Read the primary publisher’s public text and headings via direct HTML extraction
  scope: The documentation distinguishes evaluation outcomes at rule level from state per alert instance.
  result: PASS
  limitations: Official monitoring documentation only. Authenticated incident handling and keyboard behavior
    remain untested.
---

# Grafana rule and instance state

[Primary publisher](https://grafana.com/docs/grafana/latest/alerting/monitor-status/view-alert-state/)

## Observed in the source

The documentation distinguishes evaluation outcomes at rule level from state per alert instance. It describes how instance outcomes contribute to rule status.

## Transfer to original work

When a summary sits above a queue, give it a different question to answer. Rule health, impacted instances and project totals can coexist if each level explains what it counts.

## Limits and rights

Official monitoring documentation only. Authenticated incident handling and keyboard behavior remain untested. Research text only. Product UI and distribution rights for captured media were not established.

## Follow-up

Can an operator identify why a group is unhealthy without rereading every row?
