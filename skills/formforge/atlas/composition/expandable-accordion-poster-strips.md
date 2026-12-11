---
id: FF-TECH-0053
schema_version: 1
kind: technique
title: "Expandable accordion poster strips"
summary: "Colorful full-height campaign slices expand into readable chapters through native disclosure controls."
category: composition
status: active
compatibility: "Native HTML and CSS or local SVG. Use stacked disclosures, an instant state change under reduced motion and a complete static story without enhancements."
entry_type: pattern
taste_theme: "T10 — Playful Kinetic Toy & Campaign"
select_when:
- "Four or fewer campaigns can share a repeating chapter structure."
- "Every slice has a short named title and summary."
avoid_when:
- "Accidental focus would commit a change users cannot undo."
- "Chapter media needs an always-visible full-width comparison."
parameters:
- 'Fixed: Headings keep stable names and keyboard targets while width changes.'
- 'Variable: Use 3:1 expanded-to-idle width, stable headline labels and 180–260ms expansion.'
- 'Fallback: Use stacked disclosures, an instant state change under reduced motion and a complete static story without enhancements.'
responsive: "At 390px, stack short horizontal disclosure rows with complete visible labels. At 1440px, lay out vertical poster slices with one wide active chapter."
purposes: [PERSUADE, EXPLORE, EXPERIENCE]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SECTION, SURFACE]
technical_complexity: moderate
visual_complexity: moderate
interaction: "Use focus or hover as a visual preview and click or Enter to pin the disclosure."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Expose expanded state with text and keep the focused control visible during reflow. Keep focus visible and preserve the settled state under reduced motion."
performance: "Animate only a bounded strip and avoid measuring content per frame."
---

# Expandable accordion poster strips

## Taste Signature

Primary color and oversized campaign marks make the narrow slices read like toy packaging. The
active chapter opens around an intact label.

## Mechanism

Use `details` and `summary` in Grid. Enhance width via `:focus-within` or fine-pointer hover while
keeping an explicit disclosure action. Limit decorative media to the open region.

## Failure Modes & Guardrails

- Visual expansion makes labels jump out of focus → keep the summary in a stable strip.
- A hover-only preview strands touch users → make every chapter open on explicit activation.
