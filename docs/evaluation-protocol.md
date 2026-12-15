# External Blind Human Evaluation & Unseen Holdout Protocol

## 1. Cohort Separation & Holdout Intake

Formforge strictly separates three brief cohorts to prevent training/prompt leakage:

| Cohort | Location | Git Status | Purpose |
| :--- | :--- | :--- | :--- |
| **Development** | [`benchmarks/briefs/development/`](../benchmarks/briefs/development/) | Tracked | Regression, ablation, and deterministic quality gates (`D01..D12`, `R01..R02`). |
| **Disclosed Evaluation** | [`benchmarks/briefs/disclosed/`](../benchmarks/briefs/disclosed/) | Tracked | Former holdouts (`H01..H04`) disclosed in repo history; always labeled `DISCLOSED_EVALUATION`. |
| **Unseen Holdout** | [`benchmarks/holdout/`](../benchmarks/holdout/README.md) | **Gitignored** | New external briefs added locally for sealed blind evaluation; never committed prior to scoring. |

`eval-pack export --strict-unseen` hashes every brief with SHA-256 and fails closed if any brief matches a disclosed split or committed `cohort-manifest.json` hash.

---

## 2. Minimum Acceptance Requirements (`ACCEPTED_WITH_LIMITATIONS` -> `ACCEPTED`)

Per [`skills/formforge/assets/policy/thresholds.json`](../skills/formforge/assets/policy/thresholds.json) (`benchmarkTargetBlindPreference: 0.70`) and [`tools/promote-release.mjs`](../tools/promote-release.mjs), promoting a release from `ACCEPTED_WITH_LIMITATIONS` to `ACCEPTED` requires **all** of the following:

1. **Deterministic Gates:** `0` deterministic failures and `100%` reference usage coverage across all development, disclosed, and unseen holdout builds.
2. **Minimum Unseen Holdout Sample Size:** `>= 12` unseen holdout briefs (`unseenBriefCount >= 12`) whose SHA-256 digests are disjoint from all committed repository briefs.
3. **Independent Reviewers & Judgments:** `>= 2` independent external reviewers (`independenceLevel: "INDEPENDENT_EXTERNAL"`, Ed25519-signed) submitting `>= 24` blind pairwise judgments (`totalJudgments >= 24`). `SELF_REVIEW` and `CONTEXT_ISOLATED_SAME_MODEL` are rejected.
4. **Blind Preference Threshold:** Aggregate decisive win-rate `>= 70%` (`winRate >= 0.70`, `wins / (wins + losses)`) against the external baseline (e.g., `anthropics/skills/frontend-design` or pinned `taste-skill` `952435f`), accompanied by a Wilson 95% confidence interval and inter-rater agreement score.

---

## 3. End-to-End `eval-pack` Workflow

### Step 1: Export Blinded Side-by-Side Packet

Place unseen briefs in `benchmarks/holdout/` (and optional external baseline builds in `<baseline-dir>/<brief-id>/`), then run:

```bash
node skills/formforge/scripts/formforge.mjs eval-pack export \
  --briefs benchmarks/holdout \
  --baseline-dir /path/to/external-baseline-builds \
  --disclosed-manifest benchmarks/briefs/cohort-manifest.json \
  --strict-unseen \
  --viewports 390,1440 \
  --out /tmp/formforge-eval-packet \
  --json
```

This creates:
- `/tmp/formforge-eval-packet/packet/index.html` — static HTML side-by-side viewer with randomized `A` / `B` labels and zero Formforge branding.
- `/tmp/formforge-eval-packet/packet/eval-packet.json` — sealed packet metadata (`packetSeal`).
- `/tmp/formforge-eval-packet/packet/scores-template.json` — score template for reviewers.
- `/tmp/formforge-eval-packet/unblinding-key.json` — kept private by the coordinator until scoring completes.

### Step 2: Sign Reviewer Scores (Ed25519)

Each independent external reviewer fills out a scores JSON file (or downloads it from `packet/index.html`) and signs it with their Ed25519 private key:

```bash
node skills/formforge/scripts/formforge.mjs eval-pack sign \
  --scores /path/to/reviewer-1-scores.json \
  --private-key /path/to/reviewer-1.priv.pem \
  --json
```

### Step 3: Verify Signatures, Unblind, & Update Benchmark Summary

```bash
node skills/formforge/scripts/formforge.mjs eval-pack import \
  --key /tmp/formforge-eval-packet/unblinding-key.json \
  --scores /path/to/reviewer-1-scores.json,/path/to/reviewer-2-scores.json \
  --public-key /path/to/reviewer-1.pub.pem \
  --summary benchmarks/baselines/v5-benchmark-summary.json \
  --json
```

*(When multiple reviewers have distinct keys, run `eval-pack import` with each reviewer's public key or a shared signing key, or inspect each signed file cleanly before release promotion.)*

### Step 4: Check Release Promotion Gate

```bash
node tools/promote-release.mjs
```
