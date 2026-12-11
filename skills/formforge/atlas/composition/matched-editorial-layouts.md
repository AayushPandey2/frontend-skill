---
id: FF-TECH-0013
schema_version: 1
kind: technique
title: Matched editorial layouts
summary: Compare different editorial reading sequences with one frozen content inventory and a recognizable issue structure.
category: composition
status: active
compatibility: Works with native Grid and authored source order. Keep the project identity, tokens and content roles.
entry_type: technique
taste_theme: "T03 — Warm Tactile Paper & Print"
select_when:
- An editorial issue can start with orientation, an argument or a useful chronological artifact.
- The same brief can be assessed across distinct compositions with conclusive sample content.
avoid_when:
- A transactional flow relies on a fixed action sequence and familiar control placement.
- Comparing treatments would require omitting a mandatory figure, action or caveat from one variant.
parameters:
- 'Fixed: Keep issue identity, figure and caption, claim, comparison, caveat and links.'
- 'Variable: Vary the lead region, spans and first reading band.'
- 'Fallback: Return a local caption inset to the common edge when the columns stack.'
responsive: "At 390px keep each edition’s selected source order. At 1440px give the chosen lead more tracks while retaining an invariant caption seam."
purposes: [INFORM, LEARN, EXPERIENCE]
ambition: [RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, EXPLORE, ADAPT]
scope: [SECTION, SURFACE, MULTI_SURFACE]
technical_complexity: simple
visual_complexity: moderate
interaction: Keep named destinations available as the lead structure changes. Avoid changing the meaningful order through CSS placement alone.
accessibility: "Check the content sequence, heading and focus order, image fallback and long title reflow. Meet WCAG 2.2 AA for the actual colors and controls. Retain visible focus and a settled state under reduced motion."
performance: Use static flow or native Grid. Choose an image scale and crop justified by the figure's role.
relations:
  INSPIRED_BY: [FF-STUDY-0016, FF-STUDY-0015, FF-STUDY-0012]
  COMPLEMENTS: [FF-TECH-0007, FF-TECH-0015]
evidence:
- kind: browser_rendered
  method: Matched issue layouts and geometry checks in headless Chromium
  scope: Map-led, argument-led and field-journal arrangements at 320, 390, 768 and 1440 CSS px, with enlarged text and image failure checks
  result: PASS
  limitations: Original fictional issue, one engine. Reader preference and task speed were not measured.
---

# Matched editorial layouts

## Taste Signature

Treat the same issue like a series of quiet cotton-stock editions with numbered plates and relaxed
serif pacing.

## Mechanism

Use the same contents to compare three ways into a story. An orientation-led layout can give the map an opening span. An argument-led layout can put the finding, comparison and qualifier in its first band. A journal can use timed entries to make the fieldwork the main reading path. Choose that third treatment when the artifact carries useful sequence. [Flexible grid study](../../observatory/case-studies/editorial/invariant-grid-variable-composition.md) · [Artifact-led study](../../observatory/case-studies/editorial/artifact-led-portfolio.md)

1. Make an inventory of required copy, imagery, captions, caveats and destinations. Keep it complete in each composition. Reuse type and color roles so the comparison reflects the structure.
2. Choose the reading order in the markup for each route. Place regions through span and alignment on wider screens and let the same order become the narrow stack. Repeat an edge or alignment rule when it helps readers recognize related material.
3. Give an exception a job. A caption inset can register with the figure's viewing area on a wide map and return to the standard edge below the breakpoint. Check the cropped subject, caption and reading path with images unavailable.
4. Compare the first readable region, next named destination and distance to the evidence at the same widths. Check long headings and keyboard order before committing to a composition. [Related evidence grouping](local-evidence-and-caveat.md)
