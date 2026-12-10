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
select_when:
- A product combines expressive titles, longer reading and repeated dates, counts or identifiers.
- Localized content needs coordinated hierarchy across different scripts or font coverage.
avoid_when:
- A second face has no useful role and the existing family already fits the content and platform.
- Fixed title breaks, tight tracking or a bundled subset make essential localized text harder to read.
parameters:
- 'Display: choose a readable line measure and allow meaningful wrapping for long or localized titles.'
- 'Prose: set line height and measure for the script, expected reading length and available width.'
- 'Data: use tabular numerals for comparison, or monospace for identifiers and source literals.'
- 'Fallback: preserve live text, language, direction, isolation of mixed-script tokens and readable controls.'
responsive: Let long identifiers break or reflow, keep table relationships explicit, and stress-test metadata, actions and text enlargement.
purposes: [INFORM, LEARN, OPERATE, EXPERIENCE]
ambition: [PRESERVE, RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SECTION, SURFACE, SYSTEM]
technical_complexity: moderate
visual_complexity: moderate
interaction: Keep controls and event details in the same order across font choices. Test the fallback with the primary file deliberately unavailable.
accessibility: Use appropriate lang and dir, isolate independent data in mixed-direction text, and review joined forms, marks, line breaks and clipping in the target scripts.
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

Start with three jobs. Display type introduces a section or event. Body type carries the sentence and the next action. Data type supports comparison or preserves exact identifiers. Define each job's measure, alignment and wrapping before deciding whether it needs a separate family. Coordinated families illustrate how width and a Mono branch can serve different tasks. [Script and width case study](../../observatory/case-studies/type/widths-by-script-and-role.md)

1. Test a short title, the longest real title, a paragraph, a date, similar identifiers and aligned rows. Choose tabular numerals where digits need equal width and monospace where the whole string must align. Let long identifiers wrap without breaking their copyable value.
2. Map the scripts your users need. Label text with its language, set direction where appropriate, and isolate mixed-direction tokens such as times inside RTL prose. Use script-appropriate fallback faces and line heights. Inspect the fonts the browser actually rendered. A CSS family name or a fallback glyph's presence describes less than the rendered words, joining and marks.
3. Exercise the system fallback and a primary-font load failure. Keep names, event dates, current state and controls available. Measure long strings and inspect line breaks at wide and narrow widths and with text enlarged. Review text and shaping with an appropriate reader for the script before production signoff.
4. Record the exact artifact, release, redistribution notice, scope and size before vendoring a face. A specimen download or foundry trial requires its own rights check. Verify that the chosen subset and fallback actually cover the supported text. [Font and interface content reference](../../references/typography-and-content.md)
