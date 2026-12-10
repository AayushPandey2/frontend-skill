---
id: FF-STUDY-0003
schema_version: 1
kind: study
title: GitHub issues and query-owned counts
summary: Use query-local facets to keep a dense issue queue actionable; three public query states reveal
  distinct count populations.
category: operational
status: active
compatibility: Signed-out Node.js issue queue at desktop and narrow widths. Exact repository badge semantics
  and signed-in behavior remain unverified.
observations:
- At the same width state changed the issue rows and preserved the label facet vector; applying the label
  narrowed the facets.
inferences:
- A base cohort filtered by non-state tokens explains the sampled open and closed facet vector.
purposes:
- OPERATE
- EXPLORE
ambition:
- RESTRAINED
intents:
- EXPLORE
- CREATE
scope:
- COMPONENT
technical_complexity: moderate
visual_complexity: moderate
interaction: Exercised scope in claim register
accessibility: Provide named controls, explicit count scope and native row links.
performance: No timing or throughput measurements.
relations:
  INSPIRED_BY:
  - FF-SRC-0004
evidence:
- kind: interaction_tested
  method: Public input or exercised navigation
  scope: At the same width state changed the issue rows and preserved the label facet vector; applying
    the label narrowed the facets.
  result: PASS
  limitations: Direct read-only query navigation; no issue actions or in-page filter input.
- kind: browser_rendered
  method: Scoped inspection as recorded for those claims
  scope: Claim register C02, C04
  result: PASS
  limitations: See the individual claim limitations.
- kind: source_inspected
  method: Primary publisher documentation or content
  scope: Active filters to documented working statuses and excludes closed issues.
  result: PASS
  limitations: Documented membership, with no independent server-side audit.
---

# GitHub issues and query-owned counts

**Scope:** Interaction study. Signed-out Node.js issue queue at desktop and narrow widths. Exact repository badge semantics and signed-in behavior remain unverified.

## Decision

Choose one owner per count. When the visitor is narrowing a queue, place counts beside the query choices that own them. Reserve a persistent summary for a separate question such as work due before a handover. This improves the decision of where a number belongs and prevents a second status dashboard from burying the first row.

## Scope and hierarchy

GitHub's public Node.js Issues surface has repository navigation above a working queue. At 1440px a repository-work sidebar competes visually with the queue. At 390px the sidebar gives way to compact navigation and the queue still keeps its search and state controls directly before issue titles. Issue titles are the stable large text in each row, with labels and activity subordinate. The query itself shows state and label tokens, so the result scope can be read before the first issue.

| Exercised URL state | Repository Issues badge | Open / Active / Closed | List sample |
| --- | ---: | --- | --- |
| Default at 1440 and 390 | 642 | 640 / 10 / 20,652 | Open issues |
| Open with `label:doc` at 1440 | 642 | 11 / 1 / 1,382 | Open documentation issues |
| Closed with `label:doc` at 1440 and 390 | 642 | 11 / 1 / 1,382 | Closed documentation issues |

The public read-only route was navigated with three query states. State changed rows without changing the displayed facet vector within the label. Label changed the facet vector without changing the repository badge in this sample. The badge is displayed at repository level. Its exact population and freshness cannot be derived from these samples. GitHub independently documents Active as issues in Todo, In progress or In review, excluding closed issues and open ones without a qualifying state. The values are time-bound observations. The first visible issue-title link began at 346 CSS px on the desktop sample and 361 CSS px on the narrow sample, measured from the top at zero scroll. This measures access to the first title, independent of an operational priority rubric.

## Transfer and failure conditions

Model a base collection, a filtered cohort independent of the current exclusive state, and a displayed row population. For a candidate fixture, compute facets over the filtered cohort and apply the selected state to the rows. Keep query, label and selection semantics independent. If asynchronous results are used, update the scoped counts and rows from the same response version or expose a pending state. For a county permit queue, an office badge could answer how many records it owns while the queue answers how many are awaiting inspection under today's filters. For lab samples use due-before-shift as a separate priority lens only if it links to a different set of actions. On narrow layouts preserve query access, its active state and the first record ahead of secondary filters. Announce the final result scope after a committed change. The approach fails when counts silently switch populations or a global count is presented as the current result total. Candidate R05-T01.


**Sources and credits:** [FF-SRC-0004](../../sources/operations/github-issues.md) — GitHub, with issues from the Node.js project. Research reference only.

## Claim register

| ID | Classification | Claim | Evidence | Limitation |
| --- | --- | --- | --- | --- |
| C01 | OBSERVED_INTERACTION | At the same width state changed the issue rows and preserved the label facet vector; applying the label narrowed the facets. | Phase 06 evidence register, GitHub query and geometry. | Direct read-only query navigation; no issue actions or in-page filter input. |
| C02 | COMPUTED_STYLE | The first issue-title link began at 346px desktop and 361px narrow. | Bounding rect top, default route at both widths. | Baseline for link position, not a measure of task completion. |
| C03 | PUBLISHER_DOCUMENTED | Active filters to documented working statuses and excludes closed issues. | GitHub issue search guide, Active and Open filters. | Documented membership, with no independent server-side audit. |
| C04 | OBSERVED_VISUAL | The repository-work sidebar gives way to compact navigation while issue search remains above the list. | Phase 05 and Phase 06 1440 and 390 CSS px initial captures. | Signed-out view in one browser. |
| C05 | INFERRED | A base cohort filtered by non-state tokens explains the sampled open and closed facet vector. | Same label with open and closed routes. | No access to server queries, badge formula or Active membership. |
| C06 | PROPOSED_ADAPTATION | Keep count ownership explicit and move only genuinely distinct priority work into a summary. | Fixture model derived from the sampled differences. | Verify with empty, overlapping and delayed result sets. |
