---
id: FF-TECH-0004
schema_version: 1
kind: technique
title: Controlled information density
summary: Keep triage facts in each row and move investigation detail into a predictable disclosure.
category: product
status: active
compatibility: Works with native HTML and CSS. Integrate with approved project tokens.
entry_type: technique
taste_theme: "T05 — Dark Telemetry & Command Deck"
select_when:
- Users scan several similar items to decide which needs attention first.
avoid_when:
- The hidden content is needed to decide whether to open the row.
parameters:
- 'Fixed: Record titles, actionable states and focus order stay visible.'
- 'Variable: Adjust row spacing, compactness and secondary field wrapping within measured target sizes.'
- 'Fallback: Use a simple stacked row and native inline disclosure for detail.'
responsive: "At 390px move metadata under each title. At 1440px align state and timestamp as stable columns."
purposes:
- OPERATE
- EXPLORE
ambition:
- PRESERVE
- RESTRAINED
intents:
- CREATE
- REDESIGN
- REFINE
- EXPLORE
- ADAPT
scope:
- SECTION
- SURFACE
technical_complexity: moderate
visual_complexity: moderate
interaction: Native disclosure or existing accessible primitive when details are useful.
accessibility: "Keep textual status, visible focus and a name for every disclosure. Meet WCAG 2.2 AA for the actual colors and controls. Retain visible focus and a settled state under reduced motion."
performance: Avoid loading heavy detail before it is useful.
relations:
  INSPIRED_BY:
  - FF-STUDY-0002
  IMPLEMENTED_BY:
  - FF-REC-0002
  COMPLEMENTS:
  - FF-TECH-0003
evidence:
- kind: static_inspection
  method: Editorial review
  scope: Entry selection and adaptation guidance
  result: PASS
  limitations: No live-agent or browser evaluation.
---

# Controlled information density

## Taste Signature

An obsidian column, 1px hairlines and tabular metadata make the triage list feel like a quiet
command deck.

## Mechanism

Give each row a title, state and owner or consequence. Make status textual and independent
from color. Use disclosure for the explanation, with a consistent hit area and order.
Keep actions that change data outside the disclosure trigger and avoid nested interactive
controls. Stress-test narrow widths, long labels, multiple open rows and keyboard traversal.
Choose a semantic table instead when exact cross-column comparison is the primary task.

## Related knowledge

- INSPIRED_BY [FF-STUDY-0002](../../observatory/case-studies/linear-home.md).
- IMPLEMENTED_BY [FF-REC-0002](../../laboratory/operational-queue/RECIPE.md).
- COMPLEMENTS [FF-TECH-0003](credible-product-demo.md).
