# Session 1 Baseline Audit & Tier 1 Gap Analysis (`Phase 0`)

Date: `2026-12-14`  
Branch: `feat/formforge-v2` (from clean `a617a54`)  
Starter Briefs Frozen: [`01-saas-onboarding.md`](../benchmarks/tasks/01-saas-onboarding.md), [`02-dashboard-settings.md`](../benchmarks/tasks/02-dashboard-settings.md)

## 1. Repository Layout Adaptation (Zero Duplication)
Existing `a617a54` layout already cleanly separates concerns across 6 folders (`skills/formforge/`, `references/`, `scripts/`, `benchmarks/`, `reports/`, `tests/`). Rather than duplicating `references/systems/` or top-level `runtime/`, Session 1 upgrades cleanly in place:
- Visual design systems live under [`references/visual/`](../references/manifest.json) (`palettes/`, `typography/`, `backgrounds/`, `motion/`, `design-directions/`, `layouts/`, `sections/`).
- Runtime pipeline rules & anchored 0–100 scoring gates live inside portable [`skills/formforge/references/reference-pipeline.md`](../skills/formforge/references/reference-pipeline.md) and [`verification-and-critique.md`](../skills/formforge/references/verification-and-critique.md).

## 2. Baseline Run: `benchmarks/baseline/01-saas-onboarding`

| Metric | Observed Result | Notes |
| --- | --- | --- |
| Overall Gate (`verify-site.mjs`) | **FAIL** | `3/9` task interaction assertions passed |
| Overflow (`360/768/1280/1440px`) | 0 / 0 / 0 / 0 | Responsive shell fits, but interactive journey is broken |
| `axe-core` Violations | 0 | Basic semantics present, missing advanced state feedback |
| Traceability (`check-reference-usage.py`) | **NOT_RUN / MISSING (0/5)** | No `design-use-manifest.json` emitted |
| **Anchored Score (/100)** | **56 / 100 (FAIL)** | Usability `9/25`, Visual `10/20`, A11y `15/20`, Resp `9/10`, Maint `5/10`, Perf `8/10`, Prov `0/5` |

See raw report: [`verify-report.json`](../benchmarks/baseline/01-saas-onboarding/verify-report.json).

## 3. Concrete Tier 1 Component Stub Defects Identified During Audit
Inspecting the existing `references/components/` code for the 4 Tier 1 core families (`inputs`, `buttons`, `forms`, `toasts-alerts`) exposed superficial implementations needing deep engineering upgrades:
1. `cmp-forms-multi-step`: Only a single-field `<label>Org <input></label>` placeholder — lacks actual multi-step navigation (`Back`/`Next`), step progress indicator, per-step validation, and value retention.
2. `cmp-inputs-floating-label`: Plain static label stacked above input (`2px` border diff only) — lacks real CSS `:placeholder-shown` + `:focus-within` floating label behavior, live helper/error swap, and `aria-invalid` handling.
3. `cmp-inputs-otp`: Plain text box with spacing — lacks live digit filtering, automatic `XXX-XXX` formatting, and character counter.
4. `cmp-inputs-search`: Plain input — lacked live clearable `×` trigger + `Escape` clear behavior + match feedback.
5. `cmp-buttons-loading`: Contained generic copy-pasted JS checking unused `aria-pressed` / `data-armed` / `.CLS__c` branches AND locked permanently into `"Running…"` with `aria-busy="true"` without settling or preventing duplicate clicks (`disabled` / recovery).
6. `cmp-toasts-alerts-undo`: Static text `"Record archived. Undo available."` with a dead generic `"Acknowledge undo"` button that never restored an archived record.
7. `scripts/validate-catalog.py` & `scripts/check-reference-usage.py`: Lacked orphan component-directory detection and explicit `NATIVE_ORIGINAL` exception string support.
