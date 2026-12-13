# Report 00 — Phase 0 Baseline Inspection & Gap Inventory

Date: `2026-12-13`  
Base Commit: `25521af` (`evolution/epoch1-evidence`)  
Working Branch: `feat/reference-driven-skill-v2`  
Baseline Skill Version: `1.1.0-rc.1` (`skills/formforge/SKILL.md`)

## 1. Current Repository & Runtime Execution Audit

Observed baseline structure before upgrade:
- **Portable skill package**: `skills/formforge/` (`SKILL.md`, 16 command playbooks + `commands/INDEX.md`, 5 knowledge templates + `knowledge/INDEX.md`, 9 terse markdown reference prose guides under `skills/formforge/references/`, `scripts/inspect.js`, and `LICENSE`).
- **Auxiliary library**: `library/{atlas,assets,laboratory,observatory}` containing 110 one-off CSS/HTML prose snippets (`FF-TECH-0001..0110`), 15 animated SVGs (`FF-AST-0001..0015`), 12 laboratory recipes (`FF-REC-0001..0012`), and prose observatory notes.
- **Validation suite**: `scripts/validate.py` + `tests/test_validate.py` (14 unit tests covering `Portable` install isolation and frozen `Evidence` Epoch 1 hashes). Baseline passed `14/14` unit tests and `validate.py --check` (0 errors).

### Actual Runtime Execution Order Observed (`v1.1.0-rc.1`)
1. Agent loads `skills/formforge/SKILL.md` (26 lines).
2. If triggered with `/formforge <verb>`, agent looks up `skills/formforge/commands/<verb>.md` and reads listed markdown guides.
3. For normal prompts, `skills/formforge/SKILL.md` merely mentions `library/` as *"optional"* ("Open just the relevant index when a working example is needed") with **no mandatory retrieval step**, **no machine-readable component manifest**, **no requirement to open code before authoring**, and **no design-use traceability check**.
4. Post-generation verification relies on ad-hoc evaluation of `skills/formforge/scripts/inspect.js`; there is no unified CLI gating `axe-core`, multi-width functional assertions, keyboard `Tab`/focus-visible checks, or reference-usage auditing.

## 2. Frozen Benchmark Suite (`benchmarks/tasks/tasks.json`) & Holdout (`benchmarks/holdout/holdout-task.json`)

Six core tasks + one strict Phase 7 holdout task were frozen at baseline:
- `T1-saas-landing` (Kestrel Telemetry — SaaS landing)
- `T2-ops-dashboard` (DispatchGrid — dark incident dashboard)
- `T3-commerce-catalog` (Kanso Roasters — e-commerce collection + drawer)
- `T4-editorial-portfolio` (Nora Lindholm Studio — architectural monograph portfolio)
- `T5-dev-docs` (VortexKV — developer documentation portal)
- `T6-mobile-onboarding` (Fieldnote — mobile onboarding & settings stepper)
- `H1-booking-workbench` (Harbor Clinic — holdout healthcare scheduling workbench, excluded from tuning)

## 3. Baseline Benchmark Runs (`benchmarks/baseline/`)

Measured directly via Chromium `160.0.8195.19` + `axe-core` + `skills/formforge/scripts/inspect.js` via `scripts/verify-site.mjs`:

| Task | Hard Gate | 360px / 768px / 1280px / 1440px Overflow | Axe Critical/Serious | Interactions | Baseline Score (/100) | Verify Report |
| --- | --- | --- | --- | --- | ---: | --- |
| `T1-saas-landing` | PASS | 0 / 0 / 0 / 0 | 0 | 4/4 | 70 | [verify-report.json](../benchmarks/baseline/T1-saas-landing/verify-report.json) |
| `T2-ops-dashboard` | PASS | 0 / 0 / 0 / 0 | 0 | 4/4 | 71 | [verify-report.json](../benchmarks/baseline/T2-ops-dashboard/verify-report.json) |
| `T3-commerce-catalog` | PASS | 0 / 0 / 0 / 0 | 0 | 4/4 | 69 | [verify-report.json](../benchmarks/baseline/T3-commerce-catalog/verify-report.json) |
| `T4-editorial-portfolio` | **FAIL** | 0 / 0 / 0 / 0 | 0 (1 moderate `heading-order`) | 4/4 | 65 | [verify-report.json](../benchmarks/baseline/T4-editorial-portfolio/verify-report.json) |
| `T5-dev-docs` | **FAIL** | **242** / 0 / 0 / 0 | 0 | 3/3 | 61 | [verify-report.json](../benchmarks/baseline/T5-dev-docs/verify-report.json) |
| `T6-mobile-onboarding` | PASS | 0 / 0 / 0 / 0 | 0 | 5/5 | 69 | [verify-report.json](../benchmarks/baseline/T6-mobile-onboarding/verify-report.json) |
| **Average** | **4 / 6 PASS** | — | — | — | **67.5 / 100** | [scores.json](../benchmarks/baseline/scores.json) |

## 4. Severity-Ranked Gap Inventory

| ID | Gap | Severity | Evidence & Observed Root Cause |
| --- | --- | --- | --- |
| `GAP-01` | Zero component primitive library across 20 UI families | **P0** | Existing `library/atlas/components/` only has 10 short prose snippets (8–22 lines each) without complete scoped HTML/CSS/JS, interactive state handlers, preview harnesses, or accessibility tests. |
| `GAP-02` | No machine-readable manifest or deterministic retrieval | **P0** | No `references/manifest.json` or CLI retrieval script exists; agents cannot query or filter approved primitives by brief, theme, density, or role. |
| `GAP-03` | No runtime generation integration or usage traceability | **P0** | `skills/formforge/SKILL.md` never mandates reading local references before writing code and has no `design-use-manifest.json` or `check-reference-usage` audit (`0/5` provenance score across all baselines). |
| `GAP-04` | Unaudited upstream source provenance & licensing | **P1** | No structured source reports for the 10 design/component platforms; MIT notice preservation for reusable components is absent. |
| `GAP-05` | Weak narrow-viewport & accessibility enforcement at generation time | **P1** | Baseline `T5` overflowed `242px` at `360px` width; `T4` skipped `h1 -> h3`; touch targets `< 44px` and missing rich widget keyboard patterns (tabs arrowing, Escape restoration, validation live regions). |
| `GAP-06` | Repeated Inter + flat `#ffffff` styling & uncataloged visual systems | **P1** | All 6 baselines collapsed onto generic Inter + `#fff` boxes; no token-driven CSS background catalog, contrast-verified palette matrices, complete type scales, or motion fallbacks wired into builds. |
| `GAP-07` | No unified automated Playwright + axe multi-width release gate | **P2** | `evals/` was frozen for Epoch 1 only; no standalone verification runner checked arbitrary generated sites on `360/768/1280/1440` with interaction scripts and screenshots. |
