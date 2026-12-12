# Measure accessibility, layout and performance

## Trigger

`/formforge audit [target]`

## Required Context Read

Identify affected routes, controls, themes, font loading and project checks.
[accessibility-engineering](../references/accessibility-engineering.md) · [verification-and-critique](../references/verification-and-critique.md)

## Execution Steps

1. Reproduce the journey using representative data and record the baseline before suggesting changes.
2. Test WCAG 2.2 AA names, keyboard flow, focus, rendered contrast, zoom and reduced motion.
3. Measure overflow at 320, 390, 768, 1024 and 1440 CSS pixels, inspect network cost and trace layout shifts.

## Hard Guardrails

Separate scanner flags from reproduced defects. Record unavailable evidence. Edit only on a fix request.

## Output Format

Rank P0–P3 with file, state, measured result, expected bound and retest.
