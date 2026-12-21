# Formforge Benchmark Protocol (`v6.0.0-rc.1`)

## 1. Architecture & Isolation
- **Task Registry:** [`benchmarks/tasks/registry.json`](tasks/registry.json) — `22` tasks across `6` categories (`marketing`, `editorial`, `commerce`, `dashboard`, `creative`, `multi-page`), separating `6` deterministic `controlled-fixture` tasks from `16` `open-ended-brief` tasks.
- **Schemas:** [`benchmark-task.schema.json`](schemas/benchmark-task.schema.json) and [`benchmark-run.schema.json`](schemas/benchmark-run.schema.json), validated with Formforge's zero-dependency constrained schema validator.
- **Engine:** `benchmarks/lib/` (`viewports`, `tasks`, `isolation`, `evaluators`, `scoring`, `refinement`, `competitors`, `runner`, `reporter`, `cli`) reusing Formforge v6 canonical verification (`lib/verify/*`) and handoff (`lib/handoff/*`) primitives with zero duplicate browser frameworks.
- **Workspace Isolation:** Every evaluation copies the fixture or project into `.formforge/benchmarks/runs/<runId>/workspaces/` before serving over loopback `127.0.0.1:0`. Original user or fixture files are never modified.

## 2. Evaluation Separation & Honesty Rules
- **9 Independent Dimensions:** `visualQuality`, `functionalCorrectness`, `briefAdherence`, `responsiveQuality`, `accessibility`, `performance`, `routeCompleteness`, `creativeDistinctiveness`, `refinementEffectiveness`.
- **No Fabricated Scores:** `visualQuality` and `creativeDistinctiveness` remain `UNAVAILABLE` unless external multimodal critic reports are provided (`--visual-report`). Unavailable dimensions are excluded from aggregation (never treated as `0`).
- **Critical Failure Capping:** Primary route failures, critical functional failures, runtime JS/console errors, or `BLOCKER` accessibility issues cap overall score at `45`.
- **Accessibility & Performance Boundaries:** Automated WCAG 2.1/2.2 checks remain distinct from advisory APCA Lc and explicitly mark manual assistive-technology testing `NOT_PERFORMED`. Field CWV and unmeasured provider token counts are reported as `UNAVAILABLE`.

## 3. Competitor Comparison Tracks
- **Track A (`equal-budget`):** Equivalent single-directory evaluation conditions across identical Chromium viewports and rubric.
- **Track B (`best-effort`):** Strongest reasonable workflow per comparator, with methodological differences recorded explicitly.
- External SaaS/IDE tools (`v0-vercel`, `lovable`, `bolt-new`, `cursor-agent`, `claude-code-frontend`, `human-reference`) without locally supplied build artifacts are reported honestly as `UNAVAILABLE_IN_LOCAL_ENV`.

## 4. Cohort Integrity
- Existing v5 brief cohorts under `benchmarks/briefs/development/` and `benchmarks/briefs/disclosed/` remain preserved. Unseen external holdouts belong exclusively in gitignored [`benchmarks/holdout/`](holdout/README.md).
- Baseline v6 evaluation artifacts are recorded in [`benchmarks/baselines/v6-beta1-summary.json`](baselines/v6-beta1-summary.json) (historical `evaluatorVersion: 1.0.0`, preserved untouched) and [`benchmarks/baselines/v6-beta2-summary.json`](baselines/v6-beta2-summary.json) (`evaluatorVersion: 1.1.0`, `scoringVersion: 1.0.0`, nested perf telemetry and `browserVersion` populated).
- Persistent regression corpus cases live under [`benchmarks/regression-corpus/manifest.json`](regression-corpus/manifest.json) (8 distinct healthy, failure, safety, and recovery guards).
- `compareRuns()` flags `scoringVersion`, `evaluatorVersion`, and `viewportPreset` mismatches explicitly so evaluator fixes are never misread as website quality changes.
