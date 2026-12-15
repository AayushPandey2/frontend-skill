# Release Verification & Benchmark Protocol

## Release Gates

Before promoting a Formforge release, run [`tools/promote-release.mjs`](../tools/promote-release.mjs) after passing all repository checks:

- **Deterministic Gates:** Zero failures in `validate`, `unit`, `routing`, `catalog`, `browser`, `mutation`, `install`, and rendered benchmark cohorts with `100%` verified reference usage coverage.
- **Honest Release Classification:**
  - `ACCEPTED` requires Ed25519-signed external blind evaluation (`>= 12` unseen holdouts in `benchmarks/holdout/`, `>= 2` independent reviewers, `>= 24` judgments, `>= 70%` decisive win-rate) imported via `formforge eval-pack import` per [`docs/evaluation-protocol.md`](evaluation-protocol.md).
  - `ACCEPTED_WITH_LIMITATIONS` applies when all mandatory deterministic gates pass cleanly while external human blind reviews or unseen holdouts remain outside the sandboxed environment.
  - `REJECTED` or `BLOCKED` applies immediately if any mandatory check fails or required capability (such as Chromium or `--native-build` toolchain) is absent.

## Benchmark & Distribution Evidence

See [`benchmarks/protocol.md`](../benchmarks/protocol.md), [`docs/evaluation-protocol.md`](evaluation-protocol.md), [`docs/distribution.md`](distribution.md), [`benchmarks/baselines/v5-benchmark-summary.json`](../benchmarks/baselines/v5-benchmark-summary.json), and [`benchmarks/baselines/v5-ablation-summary.json`](../benchmarks/baselines/v5-ablation-summary.json).
