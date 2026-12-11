---
id: FF-TECH-0104
schema_version: 1
kind: technique
title: "Archival monograph press"
summary: "Cotton stock, numbered plates and readable marginalia establish a quiet archival publication system."
category: visual-languages
status: active
compatibility: "Native HTML and CSS or local SVG. Use plain white stock and black ink in print or forced colors."
entry_type: pattern
taste_theme: "T03 — Warm Tactile Paper & Print"
select_when:
- "A publication mixes long essays with named illustrations."
- "Print or citation integrity matters to readers."
avoid_when:
- "The layout must prioritize dense controls over reading."
- "Paper texture would compete with measured diagrams."
parameters:
- 'Fixed: Plate numbers, headings and footnote destinations remain stable.'
- 'Variable: Use warm stock, serif prose, muted ochre rules and a 60–70ch measure.'
- 'Fallback: Use plain white stock and black ink in print or forced colors.'
responsive: "At 390px, collapse marginalia below each relevant paragraph or figure. At 1440px, use one narrow note rail aligned to a generous text measure."
purposes: [INFORM, LEARN, EXPERIENCE]
ambition: [RESTRAINED]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SURFACE]
technical_complexity: simple
visual_complexity: moderate
interaction: "Use stable heading and note anchors with visible footnote backlinks."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Set text and rules on opaque stock and preserve reading order through reflow. Keep focus visible and preserve the settled state under reduced motion."
performance: "Use native flow and one small approved type family or the installed fallback."
---

# Archival monograph press

## Taste Signature

Soft off-white tones and an engraved serif voice recall a carefully bound monograph. Quiet marginal
notes show structure without card shells.

## Mechanism

Use semantic `article`, `figure` and `aside` elements on a paired paper-and-ink palette. Use Grid
only to position the note rail and print notes beside or after their references.

## Failure Modes & Guardrails

- Note references jump to disconnected text → retain the fragment ID and backlink.
- Texture conflicts with folio numbers → remove it inside the reading plane.
