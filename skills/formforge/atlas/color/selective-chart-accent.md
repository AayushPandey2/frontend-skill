---
id: FF-TECH-0009
schema_version: 1
kind: technique
title: Single accent with direct chart labels
summary: Highlight one evidence point while labels, values and position carry the full comparison.
category: color
status: active
compatibility: Fits simple comparisons with a clear editorial question. Use approved chart tokens and the existing data layer.
entry_type: technique
taste_theme: "T01 — Swiss Precision Editorial"
select_when:
- One series or observation supports the current claim and the rest provide context.
- Direct labels and a shared scale can make every value readable on its own.
avoid_when:
- Several series require equal emphasis or the priority changes without a corresponding textual cue.
- A color legend is the only way to identify values or a shared scale would misrepresent the comparison.
parameters:
- 'Fixed: Keep names, units, values, scale and limitation fixed.'
- 'Variable: Choose one measured emphasis hue and align direct labels with their marks.'
- 'Fallback: Use neutral marks with identical positions, values and caveat.'
responsive: "At 390px place labels directly under or beside the chart without hover. At 1440px align the comparison and caveat to the editorial grid."
purposes: [INFORM, LEARN, OPERATE]
ambition: [PRESERVE, RESTRAINED]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION, SURFACE]
technical_complexity: simple
visual_complexity: moderate
interaction: Display essential values and qualifiers in the default view. If a filter changes the comparison, update its text and scale together.
accessibility: "Use visible labels and exact values. Preserve mark geometry in forced colors and print, and measure each required mark against its adjacent surface. Meet WCAG 2.2 AA for the actual colors and controls. Retain visible focus and a settled state under reduced motion."
performance: Simple bars and labels can use native HTML and CSS. Use the existing chart stack when data or interactions warrant it.
relations:
  INSPIRED_BY: [FF-SRC-0040, FF-STUDY-0011, FF-STUDY-0031]
  COMPLEMENTS: [FF-TECH-0010]
evidence:
- kind: browser_rendered
  method: Matched local render in headless Chromium
  scope: Two-site fictional comparison at 320, 390, 768 and 1440 CSS px, with monochrome, forced colors and print checks
  result: PASS
  limitations: One comparison and browser engine. Reader attention and comprehension were not measured.
---

# Single accent with direct chart labels

## Taste Signature

A precise neutral chart on white stock uses one cobalt or vermilion mark.

## Mechanism

Write the comparison in one sentence and underline the piece of evidence the reader needs to see first. Assign the accent to that point and give the rest a neutral mark. Choose bar lengths, positions or small multiples according to the data. Let color support a relationship the geometry and names already express. [Datawrapper color guide](../../observatory/sources/computational-data/datawrapper.md)

1. Keep a meaningful common scale and show each name, value and unit in live text. Keep the most important caveat alongside the comparison. If the values or inclusion rules change, update the chart and its explanation together. [Metric continuity study](../../observatory/case-studies/computational/portable-metric-definition.md) · [Evidence narrative study](../../observatory/case-studies/editorial/claim-comparison-caveat.md)
2. Measure the accent and contextual marks against their adjacent chart surface. Measure labels against their own backgrounds. Keep a label or explicit annotation for any marked selection that matters beyond the visual emphasis.
3. Render with a single mark color, at narrow widths, and with forced colors or print styles. All readers should be able to recover the same comparison. If a filled mark disappears under system colors, give it a visible border using a system color or rely on the equivalent labeled values.

For a two-site survey, distinguish eight signs from three through grounded bar lengths and exact counts. State that the counts are observations from one visit. The hue has one job, which is guiding attention to the result discussed in the heading. [Semantic palette pairs](semantic-palette-pairs.md)
