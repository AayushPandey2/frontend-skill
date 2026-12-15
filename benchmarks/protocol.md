# Formforge Comparative Benchmark Protocol

## 1. Preregistered Scope & Fairness Rules
- **Canonical Cohort:** `benchmarks/briefs/cohort-manifest.json` (`12` development briefs, `2` scoped maintenance briefs, and `4` disclosed evaluation briefs relocated from `holdout/` to `benchmarks/briefs/disclosed/`).
- **Honest Disclosed Labeling:** Because `H01..H04` already existed in this repository before V5 implementation, they are classified strictly as `DISCLOSED_EVALUATION` rather than unseen external holdouts.
- **Equivalent Comparison Conditions:** Every candidate runs headless Chromium (`Playwright 1.66.0`) with `axe-core 4.14.1` across all `5` canonical viewports `[320, 390, 768, 1024, 1440]` under loopback serving.
- **No Fabricated Blind Human Preference:** Deterministic quality metrics (build success rate, zero horizontal overflow rate, zero critical/serious axe violations, 100% reference usage proof, applicable corner geometry >= 4px, cohort fingerprint diversity, and payload bytes) are measured directly by execution. Blind human aesthetic win-rates against Taste Skill (`952435f`) or external baselines are reported as `PENDING_EXTERNAL_BLIND_EVALUATION` until external Ed25519-signed judgments over gitignored [`benchmarks/holdout/`](holdout/README.md) briefs are imported via `formforge eval-pack import` per [`docs/evaluation-protocol.md`](../docs/evaluation-protocol.md).

## 2. Comparators
1. **Formforge (candidate):** Full V5 pipeline (`init -> plan -> select -> compile -> audit --all -> gate`) plus controlled subsystem ablations (`dna`, `selection`, `procedural`, `motion`).
2. **Formforge V4 Baseline (`28268ad`):** Reference metrics recorded in `tools/benchmark.mjs` (`24` builds, `4,996.5` B median transfer payload; lacked joint DNA selection, 28-inspector matrix, and 100% usage proof).
3. **Taste Skill (`952435f`):** Pinned comparator commit (`952435f63acece7d2fcb4b4d3c1786c1c43603e0`; single aesthetic mode, lacks persistent cryptographic gate, DTCG alias resolver, 5-viewport automation, and 100% usage proof).

## 3. Artifact Storage & Anti-Bloat Rule
- Rendered project directories, DOM snapshots, and screenshots are stored under `.formforge/v5/benchmarks/` (gitignored) with SHA-256 content hashes recorded in `benchmarks/baselines/v5-benchmark-summary.json` and `benchmarks/baselines/v5-ablation-summary.json`.
