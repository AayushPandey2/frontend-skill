---
id: FF-TECH-0074
schema_version: 1
kind: technique
title: "Hand-drawn botanical vignette"
summary: "A small irregular stem drawing marks a chapter transition on matte linen."
category: objects
status: active
compatibility: "Native HTML and CSS or local SVG. Use a plain rule when decorative artwork is hidden."
entry_type: pattern
taste_theme: "T07 — Botanical / Organic Soft Surface"
select_when:
- "A botanical or craft subject benefits from a quiet motif."
- "A hand-authored path can stay distinct from nearby data graphics."
avoid_when:
- "A reference diagram needs scientifically accurate species features."
- "The illustration would occupy the same row as essential labels."
parameters:
- 'Fixed: The motif adds no required information.'
- 'Variable: Use one stem, up to six leaves and subdued sage or charcoal strokes.'
- 'Fallback: Use a plain rule when decorative artwork is hidden.'
responsive: "At 390px, center a short leaf fragment at the divider. At 1440px, place the complete vignette just outside the reading column."
purposes: [INFORM, EXPERIENCE]
ambition: [RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT]
technical_complexity: simple
visual_complexity: moderate
interaction: "The motif stays inert and outside the keyboard path."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Mark purely decorative SVG as hidden and keep the next heading in reading order. Keep focus visible and preserve the settled state under reduced motion."
performance: "Use one small inline SVG with no animation or bitmap requests."
---

# Hand-drawn botanical vignette

## Taste Signature

A tapered stem and uneven leaves feel hand-inked on warm linen. Their asymmetry quiets the
transition without introducing a new control.

## Mechanism

Draw a single SVG path or a short group in a fixed `viewBox`. Inherit the sage token with
`currentColor` and align its stem to the chapter edge.

## Failure Modes & Guardrails

- Readers infer a species from decoration → use a generic silhouette or identify the species accurately.
- A vignette looks like an icon button → keep it outside the controls and remove hover cues.
