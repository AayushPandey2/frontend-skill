---
id: FF-TECH-0012
schema_version: 1
kind: technique
title: Type roles and script fallbacks
summary: Give display, prose and data independent measures and prove each required script in the chosen face or its fallback.
category: typography
status: active
compatibility: Works with approved system or web fonts. Choose fallback names and generic families for the actual target platforms.
entry_type: technique
taste_theme: "T03 — Warm Tactile Paper & Print"
select_when:
- A product combines expressive titles, longer reading and repeated dates, counts or identifiers.
- Localized content needs coordinated hierarchy across different scripts or font coverage.
avoid_when:
- A second face has no useful role and the existing family already fits the content and platform.
- Fixed title breaks, tight tracking or a bundled subset make essential localized text harder to read.
parameters:
- 'Fixed: Display, prose and data roles stay meaningful and visible across scripts.'
- 'Variable: Choose a script-specific measure and line height, keep tabular numerals for comparisons and monospace for identifiers or source literals.'
- 'Fallback: Keep live text and correct language, direction and mixed-script isolation with approved fallbacks.'
responsive: "At 390px stack metadata and allow long literals to wrap. At 1440px cap the prose measure and put data in its own aligned measure."
purposes: [INFORM, LEARN, OPERATE, EXPERIENCE]
ambition: [PRESERVE, RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SECTION, SURFACE, SYSTEM]
technical_complexity: moderate
visual_complexity: moderate
interaction: Keep controls and event details in the same order across font choices. Test the fallback with the primary file deliberately unavailable.
accessibility: "Use appropriate lang and dir, isolate independent data in mixed-direction text, and review joined forms, marks, line breaks and clipping in the target scripts. Meet WCAG 2.2 AA for the actual colors and controls. Retain visible focus and a settled state under reduced motion."
performance: Include the smallest justified approved files. Record notice, release, size and coverage, and observe loading and text fallback in the target browser.
relations:
  INSPIRED_BY: [FF-STUDY-0033]
  COMPLEMENTS: [FF-TECH-0008]
evidence:
- kind: browser_rendered
  method: Responsive render and platform-font inspection in headless Chromium
  scope: English campaign, prose and data, German headings, Arabic RTL and Hindi text, and a missing local font at narrow width
  result: PASS
  limitations: Selected samples and installed fonts on one Linux browser host. Native-reader review, platform coverage and production font loading remain unverified.
---

# Type roles and script fallbacks

## Taste Signature

Give a quiet archival text plane a distinct display serif and a readable companion face for each
required script.

## Mechanism

Start with three jobs. Display type introduces a section or event. Body type carries the sentence and the next action. Data type supports comparison or preserves exact identifiers. Define each job's measure, alignment and wrapping before deciding whether it needs a separate family. Coordinated families illustrate how width and a Mono branch can serve different tasks. [Script and width case study](../../observatory/case-studies/type/widths-by-script-and-role.md)

1. Test a short title, the longest real title, a paragraph, a date, similar identifiers and aligned rows. Choose tabular numerals where digits need equal width and monospace where the whole string must align. Let long identifiers wrap without breaking their copyable value.
2. Map the scripts your users need. Label text with its language, set direction where appropriate, and isolate mixed-direction tokens such as times inside RTL prose. Use script-appropriate fallback faces and line heights. Inspect the fonts the browser actually rendered. A CSS family name or a fallback glyph's presence describes less than the rendered words, joining and marks.
3. Exercise the system fallback and a primary-font load failure. Keep names, event dates, current state and controls available. Measure long strings and inspect line breaks at wide and narrow widths and with text enlarged. Review text and shaping with an appropriate reader for the script before production signoff.
4. Record the exact artifact, release, redistribution notice, scope and size before vendoring a face. A specimen download or foundry trial requires its own rights check. Verify that the chosen subset and fallback actually cover the supported text. [Font and interface content reference](../../references/typography-and-content.md)
