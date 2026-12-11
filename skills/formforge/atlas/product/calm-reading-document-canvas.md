---
id: FF-TECH-0079
schema_version: 1
kind: technique
title: "Calm reading document canvas"
summary: "A warm 65ch document plane and quiet outline support long reading and reliable print."
category: product
status: active
compatibility: "Native HTML and CSS or local SVG. Print black on white with the chapter hierarchy and figure captions."
entry_type: pattern
taste_theme: "T03 — Warm Tactile Paper & Print"
select_when:
- "A long document has stable heading anchors."
- "Printing or copying clean text matters."
avoid_when:
- "Most visitors need a dense multi-column data tool."
- "An outline would repeat a very short document."
parameters:
- 'Fixed: Heading hierarchy and stable fragments stay intact.'
- 'Variable: Use a cotton ground, dark serif body, 60–70ch measure and modest note marks.'
- 'Fallback: Print black on white with the chapter hierarchy and figure captions.'
responsive: "At 390px, collapse the outline into a native disclosure and use the full reading measure available. At 1440px, place a sticky outline beside a single centered document plane."
purposes: [INFORM, LEARN, OPERATE]
ambition: [RESTRAINED]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SURFACE]
technical_complexity: simple
visual_complexity: moderate
interaction: "Use anchor links and a visible skip link to the main document. Let the outline close natively when appropriate."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Set scroll margin so anchored headings and focus remain unobscured. Keep focus visible and preserve the settled state under reduced motion."
performance: "Use native flow and print CSS without virtualizing paragraphs."
---

# Calm reading document canvas

## Taste Signature

Warm stock, quiet folios and a steady serif rhythm recall a working monograph. The outline acts as
its table of contents.

## Mechanism

Use `article` headings with stable fragment IDs and a labeled `nav`. Bound text with
`max-inline-size: 65ch`. In `@media print`, strip navigation chrome and preserve tables and
captions.

## Failure Modes & Guardrails

- A sticky outline covers a destination → reserve threshold space or return it to flow.
- Print cuts a caption from its image → keep the figure together where feasible.
