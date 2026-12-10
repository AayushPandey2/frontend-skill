---
id: FF-SRC-0009
schema_version: 1
kind: source
title: APG disclosure navigation example
summary: The public example represents navigation links through disclosure buttons, with aria-expanded and
  optional arrow-key support.
category: specification
status: active
compatibility: Research reference only. Scoped Chromium render evidence.
url: https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/examples/disclosure-navigation/
creator: W3C WAI-ARIA Authoring Practices
purposes:
- OPERATE
- EXPLORE
ambition:
- PRESERVE
- RESTRAINED
topics:
- navigation
- keyboard
- disclosure
accessed_on: '2026-12-03'
availability: INSPECTED
inspected_material: Publisher material on navigation, keyboard, disclosure.
license: W3C material inspected as guidance. No source copied or public branding used.
redistribution: REFERENCE_ONLY
relations: {}
evidence:
- kind: source_inspected
  method: Read the primary publisher’s public text and headings via direct HTML extraction
  scope: The public example represents navigation links through disclosure buttons, with aria-expanded and
    optional arrow-key support.
  result: PASS
  limitations: Example and keyboard guidance only. The exercise, if recorded, covers a single disclosure in
    one Chromium build. Test actual assistive technologies when adapting it.
- kind: browser_rendered
  method: Inspected local Chromium 150.0.7871.250 captures of the public URL at 1440 × 864 and 390 × 844 CSS
    px
  scope: Wide documentation separates the local contents list from body guidance. The narrow layout orders
    the contents before the example. The desktop example was separately exercised with keyboard input.
  result: PASS
  limitations: Top and scrolled documentation states. No mobile interaction or assistive technology exercised.
- kind: interaction_tested
  method: Sent Space and Escape to the focused About disclosure in Chromium
  scope: aria-expanded changed false → true → false
  result: PASS
  limitations: One desktop keyboard sequence in the public demo. Other keys and assistive technology untested.
---

# APG disclosure navigation example

[Primary publisher](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/examples/disclosure-navigation/)

## Observed in the source

The public example represents navigation links through disclosure buttons, with aria-expanded and optional arrow-key support. Escape closes an open panel. The example also discusses closing when focus leaves its region.

**Browser observation.** Wide documentation separates the local contents list from body guidance. The narrow layout orders the contents before the example. The desktop example was separately exercised with keyboard input. Top and scrolled documentation states. No mobile interaction or assistive technology exercised.

**Keyboard observation.** Focused About and sent Space, then Escape. The disclosure’s expanded state changed from false to true and back to false.

## Transfer to original work

Keep ordinary links and disclosure controls when a site navigation system expands visually. Specify keyboard behavior, focus and state prior to adding choreography.

## Limits and rights

Example and keyboard guidance only. The exercise, if recorded, covers a single disclosure in one Chromium build. Test actual assistive technologies when adapting it. W3C material inspected as guidance. No source copied or public branding used.

## Follow-up

How do top-level navigation, Escape and focus behave when the same tree is used as an off-canvas mobile panel?
