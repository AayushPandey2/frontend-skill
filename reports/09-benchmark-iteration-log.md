# Report 09 — Benchmark & Self-Improvement Iteration Log

Task Definitions: [`benchmarks/tasks/tasks.json`](../benchmarks/tasks/tasks.json) · Holdout Task: [`benchmarks/holdout/holdout-task.json`](../benchmarks/holdout/holdout-task.json) · Log: [`benchmarks/results/iterations.jsonl`](../benchmarks/results/iterations.jsonl)

## Anchored Score Trajectory (0–100 Rubric, >= 85 Target)

| Task | Baseline (`v1.1.0-rc.1`) | Iter-01 (`v2.0.0` initial) | Iter-02 (`v2.0.0` remediated) | Delta (Baseline → Final) | Hard-Gate Result |
| --- | ---: | ---: | ---: | ---: | --- |
| `T1-saas-landing` | 70 (PASS) | 83 (PASS) | **94 (PASS)** | **+24** | 4/4 assertions · 0 overflow · 0 axe |
| `T2-ops-dashboard` | 71 (PASS) | 83 (PASS) | **93 (PASS)** | **+22** | 4/4 assertions · 0 overflow · 0 axe |
| `T3-commerce-catalog` | 69 (PASS) | 78 (**FAIL**) | **94 (PASS)** | **+25** | 4/4 assertions · 0 overflow · 0 axe |
| `T4-editorial-portfolio` | 65 (**FAIL**) | 82 (PASS) | **94 (PASS)** | **+29** | 4/4 assertions · 0 overflow · 0 axe |
| `T5-dev-docs` | 61 (**FAIL**) | 85 (PASS) | **94 (PASS)** | **+33** | 3/3 assertions · 0 overflow · 0 axe |
| `T6-mobile-onboarding` | 69 (PASS) | 82 (PASS) | **93 (PASS)** | **+24** | 5/5 assertions · 0 overflow · 0 axe |
| **Core Avg (T1–T6)** | **67.50 (4/6)** | **82.17 (5/6)** | **93.67 (6/6)** | **+26.17** | **6/6 PASS** |
| **`H1-booking-workbench` (Holdout)** | NOT_RUN | NOT_RUN | **95 (PASS)** | Unseen verification | 5/5 assertions · 0 overflow · 0 axe |

## Iteration Decisions & Evidence
- **Cycle 0 (Baseline)**: T4 failed `h1 -> h3` heading order; T5 overflowed `242px` at `360px` width; `0/5` provenance across all 6 tasks.
- **Cycle 1 (`iter-01` + Independent Critic `bd11f806`)**: Reference retrieval wired cleanly (`6/6` `check-reference-usage.py` PASS), but critic flagged T3 `h1 -> h3` heading skip, undefined `--ff-danger` CSS variable in T1/T4, retrieval synonym tie-breaking (`cmp-forms-checkout` over `cmp-forms-contact`), `T4` 3+1 orphan card row, `T2` unsynced tab highlight on reset, `T6` outer `<input type="file">` double border, and missing `[role="tablist"]` arrow-key roving focus.
- **Cycle 2 (`iter-02` + Holdout `H1`)**: Upgraded `scripts/retrieve-references.py` (hyphen splitting + role synonym expansion), `cmp-file-date-controls-file-picker` CSS (`::file-selector-button`), `scripts/verify-site.mjs` (undefined `var(--ff-*)` audit), and remediated all 6 sites + unseen holdout `H1`. Achieved `6/6` benchmark PASS + `1/1` holdout PASS with `0` undefined tokens, `0` overflows, and `0` `axe-core` violations across all severities (`critical`, `serious`, `moderate`, `minor`). Converged and stopped cleanly after 2 cycles.
