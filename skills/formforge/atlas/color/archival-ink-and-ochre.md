---
id: FF-TECH-0034
schema_version: 1
kind: technique
title: "Archival ink and ochre"
summary: "Warm stock and charcoal ink reserve muted ochre for annotations and editorial emphasis."
category: color
status: active
compatibility: "Native HTML and CSS or local SVG. Print on white stock with charcoal headings and marks."
entry_type: technique
taste_theme: "T03 — Warm Tactile Paper & Print"
select_when:
- "A monograph or exhibition essay needs long reading passages."
- "Citations and folios need a secondary role."
avoid_when:
- "Ochre must encode a warning or critical action."
- "The text would land over scans of variable darkness."
parameters:
- 'Fixed: Body ink always sits on a solid cotton-paper token.'
- 'Variable: Use warm off-white stock, charcoal primary ink and one ochre index rule.'
- 'Fallback: Print on white stock with charcoal headings and marks.'
responsive: "At 390px, move the ochre annotations below the text in order. At 1440px, align them in a margin column with a shared baseline."
purposes: [INFORM, LEARN]
ambition: [RESTRAINED]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SURFACE]
technical_complexity: simple
visual_complexity: minimal
interaction: "Links keep a full underline and use a deeper ink token on hover and focus."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Check ochre text separately from ochre rules and make notes identifiable without hue. Keep focus visible and preserve the settled state under reduced motion."
performance: "Define reusable custom properties and use a flat print theme."
---

# Archival ink and ochre

## Taste Signature

A cotton-white ground makes charcoal letters feel printed. Clay ochre appears on folio marks and
slim rules instead of taking over the prose.

## Mechanism

Pair stock and ink in `:root` and create a deeper annotation foreground for linked text. Use ochre
on the margin border and preserve links with `text-decoration` in print or monochrome.

## Failure Modes & Guardrails

- Faint annotations wash out on a tinted panel → deepen their foreground token.
- The print view is muddy → remove fills and keep dark ink rules.
