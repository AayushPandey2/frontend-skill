---
id: FF-TECH-0011
schema_version: 1
kind: technique
title: Measure variable font extents
summary: Measure the shaped label across an intended axis range before using the change in a width-constrained slot.
category: typography
status: active
compatibility: Requires an approved variable face with documented axes, plus a usable fallback for the same content.
entry_type: technique
taste_theme: "T01 — Swiss Precision Editorial"
select_when:
- A repeated label, campaign title or control needs a meaningful change of emphasis within one family.
- A fontmaker documents stable advances across the intended axis range and the layout has a defined width budget.
avoid_when:
- The role changes from proportional to mono inside a slot sized for proportional text.
- Loading, script coverage or permissions for the exact face are unresolved and the brief cannot use the fallback.
parameters:
- 'Fixed: Keep font version, string, size, language, script direction, spacing and shaping features fixed during comparison.'
- 'Variable: Measure the chosen axis and actual combinations within the intended text measures.'
- 'Fallback: Size for the widest shaped result, fallback, line wrap and enlargement.'
responsive: "At 390px allow full labels to wrap. At 1440px check the same longest strings in their actual narrow slot."
purposes: [INFORM, OPERATE, EXPERIENCE]
ambition: [PRESERVE, RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [ELEMENT, COMPONENT, SURFACE]
technical_complexity: moderate
visual_complexity: moderate
interaction: Use axes when they support a change of emphasis. Keep a persistent text or control state, and give motion an immediate reduced-motion counterpart where applicable.
accessibility: "Preserve full names as live text, verify wrap and focus in both the chosen face and fallback, and keep status legible without a weight cue. Meet WCAG 2.2 AA for the actual colors and controls. Retain visible focus and a settled state under reduced motion."
performance: Compare the size of the exact variable file with the static weights actually needed. Measure real loading and fallback changes before making performance claims.
relations:
  INSPIRED_BY: [FF-STUDY-0032]
  COMPLEMENTS: [FF-TECH-0012]
evidence:
- kind: browser_rendered
  method: Rendered range widths of complete strings in headless Chromium with the pinned Recursive v1.085 Latin-basic subset
  scope: English and German samples at 20 CSS px, isolated weight, casual, slant, cursive and mono settings, and local fallback reflow
  result: PASS
  limitations: Sampled strings in one engine and font release. Full script coverage, all axis combinations and production network performance remain unverified.
---

# Measure variable font extents

## Taste Signature

Measure typography on a neutral Swiss specimen plate with aligned baselines and a single cobalt test
mark.

## Mechanism

Use an axis to serve a role. Choose weight for emphasis, a posture for display tone, or monospacing for alignment. Keep the role's wording, language, size and plan for wrapping fixed while testing. Recursive supplies a useful example of coordinated widths within a subfamily, with a distinct axis for switching to Mono. [Recursive case study](../../observatory/case-studies/type/typographic-axes-and-extent.md)

1. Pin the face and verify its declared axis ranges. Set the unchanged axes explicitly when isolating one axis. Measure the rendered width of the complete text rather than summing glyph advances. Include actual names, localized strings, punctuation, rankings and numerals.
2. Compare the relevant endpoints and the states that will ship. Record the widest sample and check that adding boldness or changing shape will not clip beside icons, dates or controls. Repeat with font fallback and enlarged text. Reserve extra space for observed variation or let the slot wrap.
3. Keep proportion changes explicit. In the local Recursive specimen the text “Ready for field review” retained its measured width across the tested emphasis settings. The same string was wider in Mono, and the long event title grew by one CSS pixel in the sampled cursive setting. Budget for the actual string rather than assuming metric identity.

One verified release and set of strings gives evidence for those settings. Use a representative sample and record the browser, file and fallback before drawing conclusions for a product. [Script and role planning](roles-and-script-fallbacks.md)
