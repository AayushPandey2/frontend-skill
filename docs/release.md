# Release Verification & Benchmark Protocol

## Release Gates

Before promoting a Formforge V5 release, run [`tools/promote-release.mjs`](../tools/promote-release.mjs) after passing all repository checks:

- **Deterministic Gates:** Zero failures in `validate`, `unit`, `routing`, `catalog`, `browser`, `mutation`, `install`, and rendered benchmark cohorts with `100%` verified reference usage coverage.
- **Honest Release Classification:**
  - `ACCEPTED` requires external independent review verification and unseen holdout evaluation.
  - `ACCEPTED_WITH_LIMITATIONS` applies when all mandatory deterministic gates pass cleanly while external human blind reviews or unseen holdouts remain outside the sandboxed environment.
  - `REJECTED` or `BLOCKED` applies immediately if any mandatory check fails or required capability is absent.

## Benchmark Evidence

See [`benchmarks/protocol.md`](../benchmarks/protocol.md), [`benchmarks/baselines/v5-benchmark-summary.json`](../benchmarks/baselines/v5-benchmark-summary.json), and [`research/experiments/v5-ablation-summary.json`](../research/experiments/v5-ablation-summary.json).
