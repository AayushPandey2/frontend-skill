---
id: FF-STUDY-0035
schema_version: 1
kind: study
title: "Keyboard-first command palette and restrained density"
summary: "Use contextual command scope, a visible selection and an explicit recovery path."
category: operational
status: active
compatibility: "Signed-in behavior, reference contrast and assistive output were outside scope."
observations:
- "GitHub’s documentation describes contextual suggestions, keyboard execution and an Escape dismissal."
inferences:
- "Give users a compact list where name, context and shortcut can be scanned without hunting for chrome."
purposes:
- OPERATE
- EXPLORE
ambition:
- RESTRAINED
intents:
- EXPLORE
- CREATE
scope:
- SURFACE
technical_complexity: moderate
visual_complexity: moderate
interaction: Verify the input path on the adapted surface.
accessibility: Verify keyboard reach, focus, contrast and reduced motion on the adapted surface.
performance: No runtime measurement.
relations:
  INSPIRED_BY:
  - FF-SRC-0056
  - FF-SRC-0060
evidence:
- kind: source_inspected
  method: Read publisher documentation
  scope: "GitHub’s documentation describes contextual suggestions, keyboard execution and an Escape dismissal."
  result: PASS
  limitations: "Signed-in behavior, reference contrast and assistive output were outside scope."
---

# Keyboard-first command palette and restrained density

## Observed in publisher material

GitHub’s documentation describes contextual suggestions, keyboard execution and an Escape dismissal. [GitHub Command Palette documentation](https://docs.github.com/en/get-started/accessibility/github-command-palette)

## Interpretation

Give users a compact list where name, context and shortcut can be scanned without hunting for chrome. Put the query first and group options by destination or action. Use one high-contrast selection strip, 1px separators and an accessible name per action. Let arrows move the active result, Enter execute and Escape close and restore opener focus. Keep focus in the query for an editable combobox. Provide a visible opener and an empty result with a query reset.

## Unverified

Signed-in behavior, reference contrast and assistive output were outside scope.

## Related knowledge

- [FF-SRC-0056](../../sources/operations/vercel-web-interface-guidelines.md)
- [FF-SRC-0060](../../sources/operations/laws-of-ux.md)
