# Migration Guide (V2/V3/V4 -> V5)

## Consolidated Decisions

- **Single Portable Runtime:** Superseded root `engine/`, `policy/`, `kit/`, `catalog/`, Python `scripts/*.py`, and `skills/formforge/{commands,knowledge,roadmaps,runtime}/` after proving 100% parity in [`research/migration/parity.json`](../research/migration/parity.json) and [`tests/regression/v3-parity.test.mjs`](../tests/regression/v3-parity.test.mjs).
- **Compatibility Entrypoint:** [`scripts/formforge.mjs`](../scripts/formforge.mjs) remains a thin forwarding shim to [`skills/formforge/scripts/formforge.mjs`](../skills/formforge/scripts/formforge.mjs).
- **Rule Parity:** All `44` legacy rule IDs map deterministically into [`skills/formforge/assets/policy/rules.json`](../skills/formforge/assets/policy/rules.json) and active V5 inspectors.
- **Threshold Alignment:** Legacy mixed viewport defaults and 90% usage approximations were replaced strictly by [`thresholds.json`](../skills/formforge/assets/policy/thresholds.json) (`viewports: [320, 390, 768, 1024, 1440]`, `referenceCoverage: 1`).
- **Holdout Transparency:** Prior repository briefs `H01..H04` were relocated from `holdout/` to [`benchmarks/briefs/disclosed/`](../benchmarks/briefs/disclosed/) and labeled `DISCLOSED_EVALUATION`.
