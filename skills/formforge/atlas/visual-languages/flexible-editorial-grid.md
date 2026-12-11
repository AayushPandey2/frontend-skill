---
id: FF-TECH-0007
schema_version: 1
kind: technique
title: Flexible editorial grid
summary: Keep shared alignment and metadata roles while changing which part of an edition leads.
category: visual-languages
status: active
compatibility: Works with native Grid and meaningful source order inside the existing design system.
entry_type: visual-language
taste_theme: "T01 — Swiss Precision Editorial"
select_when:
- A publication or program series needs recognition across different content structures.
- Figures, arguments and comparisons take turns leading a reader through an edition.
avoid_when:
- A stable interaction task depends on controls appearing in the same order and position.
- Mandatory metadata or reading order cannot survive the proposed alignment changes.
parameters:
- 'Fixed: Keep content edges, metadata roles and the shared alignment seam.'
- 'Variable: Adjust lead, span, density and supporting image role within the modular grid.'
- 'Fallback: Return inset captions to the common edge in ordinary document flow.'
responsive: "At 390px use the edition’s source order. At 1440px reassign the lead across measured grid tracks with the same seam."
purposes: [INFORM, LEARN, EXPERIENCE]
ambition: [RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, EXPLORE, ADAPT]
scope: [SURFACE, MULTI_SURFACE]
technical_complexity: simple
visual_complexity: moderate
interaction: Keep routes, labels and focus order independent of composition.
accessibility: "Group counts with labels and caveats. Check reflow with long content, enlarged text and missing imagery. Meet WCAG 2.2 AA for the actual colors and controls. Retain visible focus and a settled state under reduced motion."
performance: Native layout needs no script, network font or duplicated wide and narrow markup per edition.
relations:
  INSPIRED_BY: [FF-STUDY-0016, FF-STUDY-0001]
  COMPLEMENTS: [FF-TECH-0001]
evidence:
- kind: browser_rendered
  method: Headless Chromium and comparison of original local specimens
  scope: Map-led, text-led and weighted-column survey arrangements at 320, 390, 768 and 1440 CSS px
  result: PASS
  limitations: One browser engine and fictional content. Reader recognition and live agent selection were not measured.
---

# Flexible editorial grid

## Taste Signature

Use sharp hairlines, a grotesque hierarchy and one cobalt register mark to hold the edition
together.

## Mechanism

Use a small set of alignments to join editions with different reading needs. The Swiss modernist precedent is a designed series in which a grid allowed markedly different relationships between image and type. The specific dimensions and type of the original work are outside this adaptation. [Swiss Grid case study](../../observatory/case-studies/editorial/invariant-grid-variable-composition.md)

1. Hold the starting edge, metadata register and shared column break. Decide which persistent labels should align at every width.
2. Freeze the content and change its visual job. Let a map establish orientation across the primary span, give a long argument a text-led measure, or pair a broad comparison with a narrow field register. Give each treatment a deliberate reading order in the HTML.
3. Permit a local alignment exception when it explains a relationship. For example, inset a map caption into the figure's text-safe edge at wide sizes. Bring it back to the standard start edge when there is one column.
4. Compare the variants in grayscale, at narrow width and with longer headings before choosing a treatment. The shared language should still be apparent from the metadata roles and alignment. Check that a lost figure leaves its meaning, that a count keeps its qualifier, and that reading and focus order agree with the intended path.

Show a grid line only where it helps explain the relationship. [Visible structural grid](../composition/visible-structural-grid.md) · [Obys Grids study](../../observatory/case-studies/obys-grids.md)
