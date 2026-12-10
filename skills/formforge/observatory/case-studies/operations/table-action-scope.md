---
id: FF-STUDY-0004
schema_version: 1
kind: study
title: Carbon table actions and selection scope
summary: Assign search, selection and row actions to distinct scopes, and define behavior when filtering
  hides selected records.
category: operational
status: active
compatibility: Publisher pattern and exercised sandboxed batch-action demo. Filter persistence and focus
  restoration remain open.
observations:
- The toolbar groups view controls and takes over batch actions during selection; the pattern suppresses
  inline actions in batch mode.
inferences:
- Store selected IDs separately from visible rows and choose an explicit hidden-selection policy per workflow.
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
interaction: Exercised scope in claim register
accessibility: Use a named selection count and preserve or restore keyboard focus deliberately.
performance: No measured performance or general table accessibility claim.
relations:
  INSPIRED_BY:
  - FF-SRC-0005
evidence:
- kind: source_inspected
  method: Primary publisher documentation or content
  scope: The toolbar groups view controls and takes over batch actions during selection; the pattern suppresses
    inline actions in batch mode.
  result: PASS
  limitations: A documented pattern is broader than the specific demo implementation.
- kind: interaction_tested
  method: Public input or exercised navigation
  scope: Selecting one row revealed batch controls; Cancel returned to zero selected.
  result: PASS
  limitations: Programmatic control activation; no focused-input restoration test.
- kind: browser_rendered
  method: Inspection of rendered page or publisher specimen
  scope: The documentation's side navigation becomes an in-page control at narrow width.
  result: PASS
  limitations: Documentation layout only.
---

# Carbon table actions and selection scope

**Scope:** Documented mechanism study. Publisher pattern and exercised sandboxed batch-action demo. Filter persistence and focus restoration remain open.

## Decision

Use a contextual toolbar when selected records have meaningful joint operations. Give it the table's existing command location so entering selection mode changes the work surface without inserting a second panel. The design decision is what receives the command, which determines toolbar placement, focus and whether hidden selection is acceptable.

## Table contract

IBM Carbon's documentation places search, filters and display controls in the table toolbar. It promotes batch controls when rows are selected and suppresses inline actions in that mode. In the standalone batch-actions demo, activating the first row checkbox changed zero selected to one and exposed the batch bar; Cancel cleared the selection. No command was executed. Table-wide commands address the view or dataset, batch commands address selected keys, and row commands address one key. Global search and pagination can change the visible rows without changing the identity of selected keys. Whether they also change selection is a product decision.

**Proposed state model.** Browse offers search, filter and display; selecting creates a set of stable record IDs; removing the final ID or cancelling returns to Browse. A displayed count derives from selected IDs, with a separate visible-selected count when necessary. For a sensitive bulk operation default to selection within visible results and tell the operator before clearing a hidden member. For an explicit cross-page workflow represent off-page selections and their count in the confirmation. Never imply that selecting one page includes the full query. On normal deselection keep focus on the surviving checkbox. On cancellation or record removal, return to the last selected control if it remains available, otherwise use a surviving neighbor or a stable table heading or toolbar. Native table semantics and real buttons cover the basic variant. A grid widget is justified by spreadsheet-like interaction only and would need its own keyboard contract.

On narrow displays keep the selected count and cancel affordance in the same visual region and move lower-priority commands behind a labeled disclosure. A customs inspection table can batch assign explicitly picked records; a photo editor can instead keep a cross-page contact sheet selection and show the hidden count. Failure conditions include command movement under a focused pointer, an invisible selection surviving a destructive action, and duplicated global controls that compete with the first row. Candidate R05-T02.


**Sources and credits:** [FF-SRC-0005](../../sources/operations/carbon.md) — IBM Carbon Design System. Research reference only.

## Claim register

| ID | Classification | Claim | Evidence | Limitation |
| --- | --- | --- | --- | --- |
| C01 | PUBLISHER_DOCUMENTED | The toolbar groups view controls and takes over batch actions during selection; the pattern suppresses inline actions in batch mode. | Carbon usage guidance, toolbar and batch actions sections. | A documented pattern is broader than the specific demo implementation. |
| C02 | OBSERVED_INTERACTION | Selecting one row revealed batch controls; Cancel returned to zero selected. | Carbon Storybook standalone example at 1440×864. | Programmatic control activation; no focused-input restoration test. |
| C03 | OBSERVED_VISUAL | The documentation's side navigation becomes an in-page control at narrow width. | Phase 05 Carbon captures. | Documentation layout only. |
| C04 | PROPOSED_ADAPTATION | Store selected IDs separately from visible rows and choose an explicit hidden-selection policy per workflow. | Selection model above. | Focus, persistence and reversibility must be exercised in the eventual fixture. |
