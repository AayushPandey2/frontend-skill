# Run the eight release gates

## Trigger

`/formforge verify`

## Required Context Read

Read the diff, `design-use-manifest.json`, baseline behavior and test instructions. Identify the target project’s verification scripts.
[verification-and-critique](../references/verification-and-critique.md) · [reference-pipeline](../references/reference-pipeline.md) · [verification-cases](../knowledge/verification-cases.md)

## Execution Steps

1. Run `scripts/audit-generation`, `scripts/verify-usage`, and `node scripts/audit-motion.mjs` (when in repository checkout) plus project unit/lint tests (`validate.py --check`, `validate-catalog.py`).
2. Run `scripts/verify-site.mjs` (or manual Playwright/`inspect.js` + `axe-core`) at `360`, `768`, `1280`, and `1440` CSS px, verifying keyboard Tab navigation, `:focus-visible`, dialog Escape restoration, and `prefers-reduced-motion: reduce`.
3. Score the build strictly against the `0–100` anchored rubric (`>=85` acceptance threshold, zero hard-gate failures). Label any unavailable check `UNVERIFIED` or `NOT_RUN`.

## Hard Guardrails

Never count a missing checkout, browser or tool as passing. Keep verification read-only unless explicitly authorized to repair.

## Output Format

Emit a G01–G08 table with PASS, FAIL, UNVERIFIED or NOT_RUN, usage check outcome, anchored `0–100` breakdown, evidence paths, and blockers.
