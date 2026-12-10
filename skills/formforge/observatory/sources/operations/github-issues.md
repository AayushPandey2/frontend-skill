---
id: FF-SRC-0004
schema_version: 1
kind: source
title: GitHub’s public Node.js issue queue
summary: The public queue shows a query field with state tokens, then Open, Active and Closed counts within
  the list controls.
category: website
status: active
compatibility: Research reference only. Scoped Chromium render evidence.
url: https://github.com/nodejs/node/issues
creator: GitHub, with issues from the Node.js project
purposes:
- OPERATE
- EXPLORE
ambition:
- PRESERVE
- RESTRAINED
topics:
- triage
- filtering
- queue-design
accessed_on: '2026-12-03'
availability: INSPECTED
inspected_material: Publisher material on triage, filtering, queue-design.
license: Project data, GitHub interface and repository code have separate rights. No UI media or code reused.
redistribution: REFERENCE_ONLY
relations: {}
evidence:
- kind: source_inspected
  method: Read the primary publisher’s public text and headings via direct HTML extraction
  scope: The public queue shows a query field with state tokens, then Open, Active and Closed counts within
    the list controls.
  result: PASS
  limitations: Read public issue state and controls. Avoid inferring authenticated views or private workflow
    behavior.
- kind: browser_rendered
  method: Inspected local Chromium 150.0.7871.250 captures of the public URL at 1440 × 864 and 390 × 844 CSS
    px
  scope: Repository sidebar gives way to compact navigation at 390px while the query, state counts and list
    still share the main region.
  result: PASS
  limitations: Initial queue and desktop scroll. Did not activate issue filters or inspect signed-in behavior.
---

# GitHub’s public Node.js issue queue

[Primary publisher](https://github.com/nodejs/node/issues)

## Observed in the source

The public queue shows a query field with state tokens, then Open, Active and Closed counts within the list controls. Rows carry issue titles and applicable labels. The repository-wide issue badge is a separate navigation context.

[Supporting publisher material 1](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/filtering-and-searching-issues-and-pull-requests)

**Browser observation.** Repository sidebar gives way to compact navigation at 390px while the query, state counts and list still share the main region. Initial queue and desktop scroll. Did not activate issue filters or inspect signed-in behavior.

## Transfer to original work

Place queue-scoped counts next to the controls that change the displayed rows. Reserve a global badge for navigation across repository sections. A count must explain its population when scopes differ.

## Limits and rights

Read public issue state and controls. Avoid inferring authenticated views or private workflow behavior. Project data, GitHub interface and repository code have separate rights. No UI media or code reused.

## Follow-up

Which status and filter counts share a denominator, and what should happen to counts after changing the query?
