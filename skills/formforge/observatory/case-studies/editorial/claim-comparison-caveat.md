---
id: FF-STUDY-0011
schema_version: 1
kind: study
title: The Pudding film dialogue and widening comparison
summary: Start with a comprehensible comparison, then widen the population and keep the relevant qualifier
  beside each change of scope.
category: expressive
status: active
compatibility: The Pudding article, opening captures and selected chart states. Broad interactive and
  accessibility coverage remains open.
observations:
- The article moves from a Disney comparison to a broader screenplay inquiry and includes methodology.
inferences:
- Couple each widened comparison with its measure and qualifier.
purposes:
- INFORM
- EXPLORE
ambition:
- EXPRESSIVE
intents:
- EXPLORE
- CREATE
scope:
- SURFACE
technical_complexity: moderate
visual_complexity: moderate
interaction: Live behavior unverified beyond declared study scope
accessibility: Provide chart summaries and direct labels, and make essential qualifiers visible without
  hover.
performance: No chart rendering or loading performance measured.
relations:
  INSPIRED_BY:
  - FF-SRC-0015
evidence:
- kind: source_inspected
  method: Primary publisher documentation or content
  scope: The article moves from a Disney comparison to a broader screenplay inquiry and includes methodology.
  result: PASS
  limitations: The study does not reproduce or independently validate the data.
- kind: browser_rendered
  method: Inspection of rendered page or publisher specimen
  scope: A typographic opening precedes prose and charts, and the narrow title block yields earlier to
    credits and prose.
  result: PASS
  limitations: The observation describes sampled page states.
---

# The Pudding film dialogue and widening comparison

**Scope:** Visual composition study. The Pudding article, opening captures and selected chart states. Broad interactive and accessibility coverage remains open.

## Decision

Choose evidence-led pacing when the reader must understand how a claim was tested. Introduce one intuitively legible example, then widen the comparison and expose the denominator each time. A full dataset explorer is useful after the reader has a reason to use it.

## Narrative and composition

Hanah Anderson and Matt Daniels open with a question about Disney dialogue, then widen the inquiry across screenplays. The typographic cover occupies its own visual field in the desktop Phase 05 sample. Credits and prose come into view earlier in the compact sample. Lower down the page, prose gives way to charts and returns to methodology. This alternation gives readers an answer to seek in each region. Immediately after the Disney comparison, the authors qualify dialogue as an imperfect proxy for plot centrality. They also distinguish screenplay text from the final film and return to sample construction in methodology. Here the display headline is a proposition, while chart labels and prose define its test. Selective chromatic distinction in the opening contributes hierarchy. It supplies no contrast values or palette tokens.

For another dataset, organize the page around proposition → concrete comparison → wider sample → qualifier → optional exploration. Keep prose line length and chart label readability as independent layout constraints. Put the limitation next to the chart that changes the inference, then include a full methodology for reproducibility. When two selectable groups share a chart, explain the units and shape of the comparison before control use. Preserve the story reading order on narrow layouts by stacking caption and evidence together. Where needed give the chart a portable text summary and link to a directly accessible table.

Keep the relation between claim, measure and qualifier invariant. Vary the number of widening steps, annotation placement and chart type. A machine-maintenance explainer can begin with two runs, then compare across stations and expose the missing-sensor rule. A policy brief can start with one neighborhood before widening and exposing the population excluded by sampling. The mechanism fails when changing a chart control silently changes what the metric means, or a decorative chart is offered for a claim readers cannot find in it. Candidate R05-T12.


**Sources and credits:** [FF-SRC-0015](../../sources/editorial-type/pudding.md) — The Pudding, with Hanah Anderson and Matt Daniels. Research reference only.

## Claim register

| ID | Classification | Claim | Evidence | Limitation |
| --- | --- | --- | --- | --- |
| C01 | PUBLISHER_DOCUMENTED | The article moves from a Disney comparison to a broader screenplay inquiry and includes methodology. | The Pudding article, main narrative and methodology. | The study does not reproduce or independently validate the data. |
| C02 | OBSERVED_VISUAL | A typographic opening precedes prose and charts, and the narrow title block yields earlier to credits and prose. | Phase 05 captures at 1440 and 390 CSS px, desktop scroll sample. | The observation describes sampled page states. |
| C03 | PROPOSED_ADAPTATION | Couple each widened comparison with its measure and qualifier. | Original maintenance and policy examples. | Exercise chart controls, data alternatives and long labels in a later original fixture. |
