# Run the eight release gates

## Trigger

`/formforge verify`

## Required Context Read

Read the diff, baseline behavior and test instructions. Identify the target project’s test commands.
[verification-and-critique](../references/verification-and-critique.md) · [verification-cases](../knowledge/verification-cases.md)

## Execution Steps

1. Run permitted project tests and inspect the result. Check scope, data integrity and regressions.
2. Tab forward and back, activate, dismiss, check focus return and retry.
3. Repeat at 320, 390, 768, 1024 and 1440 CSS pixels with reduced motion. Check the static endpoint and forced colors.

## Hard Guardrails

Never count a missing checkout, browser or tool as passing. Keep verification read-only.

## Output Format

Emit a G01–G08 table with PASS, FAIL, UNVERIFIED or NOT_APPLICABLE, evidence and blockers.
