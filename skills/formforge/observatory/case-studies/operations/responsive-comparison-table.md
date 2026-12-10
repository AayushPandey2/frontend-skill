---
id: FF-STUDY-0009
schema_version: 1
kind: study
title: USWDS tables and the unit of comparison
summary: Choose horizontal comparison or stacked records by which relationship a narrow layout must preserve.
category: operational
status: active
compatibility: USWDS documented variant guidance. No responsive prototype or assistive technology tested.
observations:
- USWDS distinguishes horizontally scrollable and stacked table variants with guidance for their use.
inferences:
- Preserve the task's comparison axis when selecting a narrow layout.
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
accessibility: Preserve caption, header associations and a clear scroll cue when wide comparison is essential.
performance: Rendering cost depends on data size and is unmeasured.
relations:
  INSPIRED_BY:
  - FF-SRC-0010
evidence:
- kind: source_inspected
  method: Primary publisher documentation or content
  scope: USWDS distinguishes horizontally scrollable and stacked table variants with guidance for their
    use.
  result: PASS
  limitations: No demonstration was exercised in this study.
---

# USWDS tables and the unit of comparison

**Scope:** Documented mechanism study. USWDS documented variant guidance. No responsive prototype or assistive technology tested.

## Decision

Select the responsive table variant by the visitor's unit of thought. If two records must be compared across the same headings, preserve column alignment. If a visitor looks up one entity and reads its attributes, a stacked presentation can keep that record whole.

## Layout and implementation

USWDS distinguishes scrollable and stacked treatments and documents different use cases. It calls for a focusable scroll wrapper and data labels for stacked cells. Its stacked-header option promotes the first cell visually; the stacked treatment is incompatible with its sticky-header and sortable variants. For experimental runs, comparing mean and uncertainty across records requires a stable horizontal axis. Put repeated headings above each measure and retain a visible first column or per-row label as appropriate. When the viewport narrows, keep the table itself in a named scroll region so the rest of the page does not scroll horizontally. For a sampling-site directory the visitor is reading one location: a compact label and its relevant fields can form a self-contained block, keeping any inline heading role explicit. Preserve order in DOM and avoid hiding the very measure needed by a narrow visitor.

Use a single semantic table when the structure is genuinely relational. A separate labeled list may be valid for a directory whose relationships are within rows. If both representations reuse the same data, keep sort, filtering and empty state aligned, and expose one active view. Freeze units and identity, vary visible supportive fields, column width and wrapping. Avoid stacking every value into repetitive unlabeled prose, or breaking a comparison into cards which prevent relative reading. Candidate R05-T07; ties to R05-T36.


**Sources and credits:** [FF-SRC-0010](../../sources/operations/uswds.md) — U.S. General Services Administration. Research reference only.

## Claim register

| ID | Classification | Claim | Evidence | Limitation |
| --- | --- | --- | --- | --- |
| C01 | PUBLISHER_DOCUMENTED | USWDS distinguishes horizontally scrollable and stacked table variants with guidance for their use. | USWDS Table variants and usability guidance. | No demonstration was exercised in this study. |
| C02 | PROPOSED_ADAPTATION | Preserve the task's comparison axis when selecting a narrow layout. | Original experiment comparison and directory contract. | Verify reading order, sticky behavior, zoom and header association. |
