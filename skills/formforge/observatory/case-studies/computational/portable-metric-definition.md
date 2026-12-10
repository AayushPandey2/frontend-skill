---
id: FF-STUDY-0031
schema_version: 1
kind: study
title: Our World in Data and keeping metric semantics through comparison
summary: Keep units, population and exclusions visible across chart and table views so editorial clarity
  survives exploration.
category: expressive
status: active
compatibility: Chart, documentation and a narrow Line → Table → Line exercise. Download and assistive
  technology remain untested.
observations:
- The metric excludes land-use change, uses territorial attribution, and handles international shipping
  and aviation outside individual national totals.
inferences:
- Preserve one metric definition and selection state across representations.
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
interaction: Exercised scope in claim register
accessibility: Offer text alternatives for comparison, named controls and accessible tabular data where
  designated.
performance: No chart performance or generalized accessibility claim.
relations:
  INSPIRED_BY:
  - FF-SRC-0039
evidence:
- kind: source_inspected
  method: Primary publisher documentation or content
  scope: The metric excludes land-use change, uses territorial attribution, and handles international
    shipping and aviation outside individual national totals.
  result: PASS
  limitations: Scope is this chart and source revision, with no independent data audit.
- kind: browser_rendered
  method: Inspection of rendered page or publisher specimen
  scope: The narrow opening places metric title and definition above a populated line chart and controls.
  result: PASS
  limitations: Optional cookie notice obscures a lower region; controls and screen-reader coverage narrowly
    scoped.
- kind: interaction_tested
  method: Public input or exercised navigation
  scope: Switching Line → Table → Line changed representations and kept the metric heading and short exclusion
    visible.
  result: PASS
  limitations: One chart and default selection only; no country filtering or AT.
---

# Our World in Data and keeping metric semantics through comparison

**Scope:** Interaction study. Chart, documentation and a narrow Line → Table → Line exercise. Download and assistive technology remain untested.

## Decision

When visitors compare values, give the measure an identity independent of the view. Preserve time range, unit, included entities, exclusions and provenance while switching representations. A narrow chart needs the same definition as an export or a table.

## Semantics and presentation

The reference chart defines annual carbon dioxide emissions from fossil fuels and industry, excluding land-use change. The underlying definition is territorial rather than consumption-based. The documentation assigns international aviation and shipping to the global total rather than individual countries. The narrow sampled chart keeps its title and short definition ahead of the plot while chart tabs and country controls occupy the immediate context. The consent banner limited lower controls in the sampled viewport. Selecting Table changed the plot into country or region rows with a 2025 values column and trend information. Returning to Line restored the plot. The heading and exclusion stayed visible; the table added explicit tonnes units. The definition's details belong near interpretation and in the accompanying source record; a short label can still provide the unit and the major exclusion at the top. Preserve an explicit source and revision date if data is updated.

For a fictional regional water-quality comparison make the choice of reporting sites visible and explain missed sampling periods on the table and chart. For team reliability metrics define the denominator as successful runs per eligible attempt and keep the same filters while changing representation. In the original design preserve labels within the interface and give the reader a plain route to definitions and data. Use explanatory annotations on the plot and either a separately tested semantic table or a suitable text summary. Both exact values and trend context remain important for different tasks. A chart fails when its scale changes silently, a global total appears to sum directly from incomparable subsets, or an excluded population can be discovered only in external documentation. Candidate R05-T36 and R05-A11.


**Sources and credits:** [FF-SRC-0039](../../sources/computational-data/owid.md) — Our World in Data and the chart’s credited data sources. Research reference only.

## Claim register

| ID | Classification | Claim | Evidence | Limitation |
| --- | --- | --- | --- | --- |
| C01 | PUBLISHER_DOCUMENTED | The metric excludes land-use change, uses territorial attribution, and handles international shipping and aviation outside individual national totals. | Our World in Data chart description, methodological notes and credited Global Carbon Project source. | Scope is this chart and source revision, with no independent data audit. |
| C02 | OBSERVED_VISUAL | The narrow opening places metric title and definition above a populated line chart and controls. | Browser paint frames at 390×844. | Optional cookie notice obscures a lower region; controls and screen-reader coverage narrowly scoped. |
| C03 | OBSERVED_INTERACTION | Switching Line → Table → Line changed representations and kept the metric heading and short exclusion visible. | Live pointer activation of the named tabs at 390×844. | One chart and default selection only; no country filtering or AT. |
| C04 | PROPOSED_ADAPTATION | Preserve one metric definition and selection state across representations. | Original water-quality and reliability adaptations. | Verify data parity under view changes, missing values and narrow reflow. |
