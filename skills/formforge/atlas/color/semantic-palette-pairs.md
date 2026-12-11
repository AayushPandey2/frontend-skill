---
id: FF-TECH-0010
schema_version: 1
kind: technique
title: Semantic palette pairs across themes
summary: Define foreground and adjacent-surface pairs for each role before applying light or dark palette values.
category: color
status: active
compatibility: Reuse the host token and theme contracts. Works with CSS variables or equivalent semantic aliases.
entry_type: technique
taste_theme: "T05 — Dark Telemetry & Command Deck"
select_when:
- The same content and controls need to retain their hierarchy across palettes.
- Text and interactive cues appear over independently themed surfaces.
avoid_when:
- A fixed identity palette and surface already meet the brief and no additional theme is needed.
- Color variants introduce a different semantic interpretation of an existing action, state or measure.
parameters:
- 'Fixed: Keep the semantic foreground and adjacent-surface role for every state.'
- 'Variable: Evaluate every real pair of text, boundaries, focus and chart marks across renderings.'
- 'Fallback: Use system colors and retain visible names and outlines in forced colors.'
responsive: "At 390px keep readouts on the same solid tier while stacking. At 1440px separate rails and content with a neutral hairline."
purposes: [INFORM, PERSUADE, OPERATE, EXPERIENCE]
ambition: [PRESERVE, RESTRAINED]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SURFACE, SYSTEM, MULTI_SURFACE]
technical_complexity: simple
visual_complexity: moderate
interaction: Preserve visible focus, link affordance and native state feedback across palette changes.
accessibility: "Verify actual text, focus and meaningful graphic pairs in each theme. Keep textual cues and respect forced colors. Meet WCAG 2.2 AA for the actual colors and controls. Retain visible focus and a settled state under reduced motion."
performance: Theme color aliases are enough for static tokens. Reuse the host theme control where one exists.
relations:
  COMPLEMENTS: [FF-TECH-0007, FF-TECH-0008, FF-TECH-0009]
evidence:
- kind: accessibility_checked
  method: Relative luminance from computed colors and keyboard checks in headless Chromium
  scope: Matched editorial and campaign specimens in light, dark and monochrome palettes, including focus and chart marks
  result: PASS
  limitations: Sampled role pairs and controls in one browser engine. Full WCAG conformance and screen-reader behavior were not evaluated.
---

# Semantic palette pairs across themes

## Taste Signature

Build a low-glare slate ramp and reserve a brighter line for focus.

## Mechanism

List the foreground role, its adjacent surface and its purpose together. Start with body and secondary text on canvas and panel, linked text on its actual backing, and the focus outline on the surface surrounding the control. Treat a faint separator and a border essential to recognizing an input as different roles. Assign values to the pairings before making a shade ramp. [Color reference](../../references/color-and-surfaces.md)

When adding an authorized alternative theme, hold each role's job steady. A chart emphasis token can change hue in a dark palette while remaining tied to the same evidence. Use a separate action or focus role, with visible link and focus styling. If status has meaning, pair it with a name, icon or structural cue and keep that cue in every palette.

Measure rendered foreground and background pairs under the intended normal and interactive states. Apply the relevant WCAG text or non-text threshold. For consistency a project can target 4.5:1 for all specimen text, including large text. Recheck overlays, adjacent focus surfaces and any theme that swaps a surface. Leave decorative separators quiet where spacing and labels already establish grouping. [WCAG text contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [WCAG non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)

Use a monochrome review and forced-colors emulation to find roles whose meaning was carried by hue. Test the actual controls under keyboard focus. Preserve underlines, native selected-state feedback and exact values as the palette changes.
