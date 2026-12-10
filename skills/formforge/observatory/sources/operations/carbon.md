---
id: FF-SRC-0005
schema_version: 1
kind: source
title: Carbon data table guidance
summary: The component guidance assigns search, global filters and display settings to the toolbar.
category: documentation
status: active
compatibility: Research reference only. Scoped Chromium render evidence.
url: https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines
creator: IBM Carbon Design System
purposes:
- OPERATE
ambition:
- PRESERVE
- RESTRAINED
topics:
- tables
- toolbar
- batch-actions
accessed_on: '2026-12-03'
availability: INSPECTED
inspected_material: Publisher material on tables, toolbar, batch-actions.
license: Documentation and component code have separate usage terms. No component code or illustrations acquired.
redistribution: REFERENCE_ONLY
relations: {}
evidence:
- kind: source_inspected
  method: Read the primary publisher’s public text and headings via direct HTML extraction
  scope: The component guidance assigns search, global filters and display settings to the toolbar.
  result: PASS
  limitations: Treat design-system guidance as a documented pattern. Its example component has not been audited
    here.
- kind: browser_rendered
  method: Inspected local Chromium 150.0.7871.250 captures of the public URL at 1440 × 864 and 390 × 844 CSS
    px
  scope: The documentation places its contents navigation in a desktop side area and an on-page control on
    the narrow view. The desktop lower capture shows a table demo below the guidance header.
  result: PASS
  limitations: Rendered guidance and demo frame only. Selection and filters were not exercised.
---

# Carbon data table guidance

[Primary publisher](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines)

## Observed in the source

The component guidance assigns search, global filters and display settings to the toolbar. Selecting rows promotes batch actions into that area while suppressing inline actions. A toolbar-level action and a row action have different scopes.

**Browser observation.** The documentation places its contents navigation in a desktop side area and an on-page control on the narrow view. The desktop lower capture shows a table demo below the guidance header. Rendered guidance and demo frame only. Selection and filters were not exercised.

## Transfer to original work

Design the queue around three action scopes: global, selection and row. Change prominence as selection changes while preserving predictable focus and exit behavior.

## Limits and rights

Treat design-system guidance as a documented pattern. Its example component has not been audited here. Documentation and component code have separate usage terms. No component code or illustrations acquired.

## Follow-up

What happens to focus, selection and batch actions when live filtering removes a selected row?
