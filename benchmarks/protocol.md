# Formforge V5 Comparative Benchmark Protocol

## 1. Preregistered Scope & Fairness Rules
- **Canonical Cohort:** `benchmarks/briefs/cohort-manifest.json` (`12` development briefs, `2` scoped maintenance briefs, and `4` disclosed evaluation briefs relocated from `holdout/` to `benchmarks/briefs/disclosed/`).
- **Honest Disclosed Labeling:** Because `H01..H04` already existed in this repository before V5 implementation, they are classified strictly as `DISCLOSED_EVALUATION` rather than unseen external holdouts.
- **Equivalent Comparison Conditions:** Every candidate runs headless Chromium (`Playwright 1.66.0`) with `axe-core 4.14.1` across all `5` canonical viewports `[320, 390, 768, 1024, 1440]` under loopback serving.
- **No Fabricated Blind Human Preference:** Deterministic quality metrics (build success rate, zero horizontal overflow rate, zero critical/serious axe violations, 100% reference usage proof, applicable corner geometry >= 4px, cohort fingerprint diversity, and payload bytes) are measured directly by execution. Blind human aesthetic win-rates against Taste Skill (`952435f`) or baseline Formforge are reported as `PENDING_EXTERNAL_BLIND_EVALUATION` until scored by external reviewers from blinded comparison packets.

## 2. Comparators
1. **Formforge V5 (candidate):** Full V5 pipeline (`init -> plan -> select -> compile -> audit --all -> gate`) plus controlled subsystem ablations (`dna`, `selection`, `procedural`, `motion`).
2. **Formforge V4 Baseline (`28268ad`):** Summarized in `benchmarks/v4/summary.json` (72 builds / 3 variants, no joint DNA selection or 28-inspector matrix).
3. **Taste Skill (`952435f`):** Inspected in `research/competitor-analysis.md` (single aesthetic mode, lacks persistent cryptographic gate, DTCG alias resolver, 5-viewport automation, and 100% usage proof).

## 3. Artifact Storage & Anti-Bloat Rule
- Rendered project directories, DOM snapshots, and screenshots are stored under `.formforge/v5/benchmarks/` (gitignored) with SHA-256 content hashes recorded in `benchmarks/baselines/v5-benchmark-summary.json` and `research/experiments/v5-ablation-summary.json`.
