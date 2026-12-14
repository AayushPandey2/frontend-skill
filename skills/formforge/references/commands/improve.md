# Improve Workflow

## TRIGGER ALARM
Never execute skill self-modification during an ordinary client website build.

## USE THIS WHEN
Use for `/formforge improve` or `/formforge evolve` strictly during authorized Formforge repository development.

## DO NOT USE THIS WHEN
Do not use against disclosed holdout briefs to tune thresholds or conceal regressions.

## REQUIRED INPUTS
- Writable Formforge repository root, baseline failure report, and development brief cohort.

## PROCEDURE
1. Classify the failing build by responsible shared subsystem in `scripts/lib/` or `assets/catalog/`.
2. Reproduce the failure in a minimal deterministic fixture before changing runtime code.
3. Implement the smallest durable fix or run `formforge experiment ablate` on the mechanism.
4. Test across multiple dissimilar development briefs within configured iteration caps.
5. Record all outcomes, including neutral and regressed runs, in the experiment ledger.

## VERIFICATION GATE
Promote changes only when unit, routing, catalog, browser, and mutation suites all pass with zero regressions.
