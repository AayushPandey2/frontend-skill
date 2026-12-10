---
id: FF-SRC-0007
schema_version: 1
kind: source
title: Sentry issue workflow and review states
summary: The public docs define For Review as a subset of Unresolved.
category: documentation
status: active
compatibility: Research reference only. Published or static text evidence.
url: https://docs.sentry.io/product/issues/
creator: Sentry
purposes:
- OPERATE
ambition:
- PRESERVE
- RESTRAINED
topics:
- queue-design
- state-model
- triage
accessed_on: '2026-12-03'
availability: INSPECTED
inspected_material: Publisher material on queue-design, state-model, triage.
license: Public docs for reference. Screenshots, platform brand and source each require separate permission
  review.
redistribution: REFERENCE_ONLY
relations: {}
evidence:
- kind: source_inspected
  method: Read the primary publisher’s public text and headings via direct HTML extraction
  scope: The public docs define For Review as a subset of Unresolved.
  result: PASS
  limitations: Descriptions of named views, not an authenticated Sentry session. No pixel or responsive claims.
---

# Sentry issue workflow and review states

[Primary publisher](https://docs.sentry.io/product/issues/)

## Observed in the source

The public docs define For Review as a subset of Unresolved. Regressed issues have been resolved earlier and returned, and escalating archived issues can exceed forecast volume.

## Transfer to original work

Separate lifecycle state from review attention. Treat queue filters as sets with documented membership so a single issue can appear under two useful scopes without suggesting it was counted twice in the same total.

## Limits and rights

Descriptions of named views, not an authenticated Sentry session. No pixel or responsive claims. Public docs for reference. Screenshots, platform brand and source each require separate permission review.

## Follow-up

How should overlapping filters and regression states be explained in accessible status text?
