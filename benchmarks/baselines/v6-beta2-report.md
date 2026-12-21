# Formforge Benchmark Evaluation Report — `beta2-baseline`

## 1. Executive Summary
- **Formforge Version:** `6.0.0-beta.2` | **Evaluator:** `1.1.0` | **Scoring:** `1.0.0`
- **Execution Mode:** `REAL_BROWSER` | **Status:** `COMPLETED`
- **Tasks Planned:** 6 | **Evaluated (Real Browser):** 6 | **Brief-Only (Not Generated):** 0 | **Failed:** 0
- **Mean Overall Score (available dimensions only):** 98.9/100
- **Visual Evaluation Status:** `UNAVAILABLE` (multimodal visual judgment not fabricated)
- **Total Screenshots Captured:** 48
- **Critical-Failure Capped Tasks:** 0

## 2. Environment & Methodology
- **Timestamp:** `2026-12-21T09:51:24.257Z`
- **Git Commit:** `1362764700790c7f8cb69eb29545b7fe270dce46`
- **Config Hash:** `9d3591aec7f8a4398e28f30b4a53db2d6b08ea53f16291d6d3fe810229e80b99`
- **Node.js:** `v26.15.1` (linux/x64)
- **Browser:** `chromium-cdp` (`Chrome/160.0.8195.19`, `live-cdp`)
- **Network Conditions:** `loopback-localhost-127.0.0.1`
- **Viewport Preset:** `full` (320x568, 414x896, 768x1024, 1280x800, 1440x900, 1920x1080)
- **Known Environment Limitations:** Optional axe-core package is not installed; built-in zero-dep WCAG 2.2 DOM evaluator used. | Manual assistive-technology screen-reader testing is NOT_PERFORMED in automated benchmark runs. | Loopback localhost network conditions do not represent real-world WAN latency or field CWV.

## 3. Task Results by Dimension

| Task ID | Category | Kind | Mode | Overall | Func | Brief | Resp | A11y | Perf | Routes | Visual | Cap? |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `mkt-saas-landing` | marketing | controlled-fixture | `REAL_BROWSER` | **97.8/100** | 100/100 | 88.9/100 | 100/100 | 100/100 | 100/100 | 100/100 | UNAVAILABLE | NO |
| `ed-digital-magazine` | editorial | controlled-fixture | `REAL_BROWSER` | **100/100** | 100/100 | 100/100 | 100/100 | 100/100 | 100/100 | 100/100 | UNAVAILABLE | NO |
| `com-product-detail` | commerce | controlled-fixture | `REAL_BROWSER` | **97.8/100** | 100/100 | 88.9/100 | 100/100 | 100/100 | 100/100 | 100/100 | UNAVAILABLE | NO |
| `app-analytics-dashboard` | dashboard | controlled-fixture | `REAL_BROWSER` | **97.8/100** | 100/100 | 88.9/100 | 100/100 | 100/100 | 100/100 | 100/100 | UNAVAILABLE | NO |
| `exp-typography-led` | creative | controlled-fixture | `REAL_BROWSER` | **100/100** | 100/100 | 100/100 | 100/100 | 100/100 | 100/100 | 100/100 | UNAVAILABLE | NO |
| `mp-saas-website` | multi-page | controlled-fixture | `REAL_BROWSER` | **100/100** | 100/100 | 100/100 | 100/100 | 100/100 | 100/100 | 100/100 | UNAVAILABLE | NO |

## 4. Functional, Responsive, Accessibility & Performance Details

### `mkt-saas-landing` — B2B Observability SaaS Landing Page
- **Routes:** / (history.back verified: false)
- **Functional:** 3/3 passed (0 timeouts)
- **Responsive:** 6 viewports, overflow: 0, clipped: 0, screenshots: 6
- **Accessibility (Automated):** WCAG contrast failures: 0, BLOCKER: 0, manual testing: `NOT_PERFORMED`
- **Performance (Loopback Lab):** transferBytes: 13097, domContentLoadedMs: 52.4, loadMs: 74, CLS: 0, resourceCount: 3, consoleErrors: 0, networkErrors: 0, field CWV: `UNAVAILABLE`
- **Contact Sheet:** `/home/main/Desktop/Projects/Skills/frontend-skill/.formforge/benchmarks/runs/beta2-baseline/tasks/mkt-saas-landing/contact-sheet.png`

### `ed-digital-magazine` — Quarterly Digital Design Magazine
- **Routes:** / (history.back verified: false)
- **Functional:** 2/2 passed (0 timeouts)
- **Responsive:** 6 viewports, overflow: 0, clipped: 0, screenshots: 6
- **Accessibility (Automated):** WCAG contrast failures: 0, BLOCKER: 0, manual testing: `NOT_PERFORMED`
- **Performance (Loopback Lab):** transferBytes: 8985, domContentLoadedMs: 39.8, loadMs: 58.6, CLS: 0, resourceCount: 3, consoleErrors: 0, networkErrors: 0, field CWV: `UNAVAILABLE`
- **Contact Sheet:** `/home/main/Desktop/Projects/Skills/frontend-skill/.formforge/benchmarks/runs/beta2-baseline/tasks/ed-digital-magazine/contact-sheet.png`

### `com-product-detail` — Precision Espresso Machine Product Detail Page
- **Routes:** / (history.back verified: false)
- **Functional:** 3/3 passed (0 timeouts)
- **Responsive:** 6 viewports, overflow: 0, clipped: 0, screenshots: 6
- **Accessibility (Automated):** WCAG contrast failures: 0, BLOCKER: 0, manual testing: `NOT_PERFORMED`
- **Performance (Loopback Lab):** transferBytes: 9292, domContentLoadedMs: 86.7, loadMs: 87, CLS: 0, resourceCount: 3, consoleErrors: 0, networkErrors: 0, field CWV: `UNAVAILABLE`
- **Contact Sheet:** `/home/main/Desktop/Projects/Skills/frontend-skill/.formforge/benchmarks/runs/beta2-baseline/tasks/com-product-detail/contact-sheet.png`

### `app-analytics-dashboard` — Operational Telemetry Analytics Dashboard
- **Routes:** / (history.back verified: false)
- **Functional:** 3/3 passed (0 timeouts)
- **Responsive:** 6 viewports, overflow: 0, clipped: 0, screenshots: 6
- **Accessibility (Automated):** WCAG contrast failures: 0, BLOCKER: 0, manual testing: `NOT_PERFORMED`
- **Performance (Loopback Lab):** transferBytes: 10058, domContentLoadedMs: 85.9, loadMs: 136.2, CLS: 0, resourceCount: 3, consoleErrors: 0, networkErrors: 0, field CWV: `UNAVAILABLE`
- **Contact Sheet:** `/home/main/Desktop/Projects/Skills/frontend-skill/.formforge/benchmarks/runs/beta2-baseline/tasks/app-analytics-dashboard/contact-sheet.png`

### `exp-typography-led` — Interactive Typography Specimen Microsite
- **Routes:** / (history.back verified: false)
- **Functional:** 3/3 passed (0 timeouts)
- **Responsive:** 6 viewports, overflow: 0, clipped: 0, screenshots: 6
- **Accessibility (Automated):** WCAG contrast failures: 0, BLOCKER: 0, manual testing: `NOT_PERFORMED`
- **Performance (Loopback Lab):** transferBytes: 7521, domContentLoadedMs: 69.6, loadMs: 78.6, CLS: 0, resourceCount: 3, consoleErrors: 0, networkErrors: 0, field CWV: `UNAVAILABLE`
- **Contact Sheet:** `/home/main/Desktop/Projects/Skills/frontend-skill/.formforge/benchmarks/runs/beta2-baseline/tasks/exp-typography-led/contact-sheet.png`

### `mp-saas-website` — Connected 3-Route SaaS Website
- **Routes:** /, /pricing.html, /docs.html (history.back verified: true)
- **Functional:** 3/3 passed (0 timeouts)
- **Responsive:** 6 viewports, overflow: 0, clipped: 0, screenshots: 18
- **Accessibility (Automated):** WCAG contrast failures: 0, BLOCKER: 0, manual testing: `NOT_PERFORMED`
- **Performance (Loopback Lab):** transferBytes: 6169, domContentLoadedMs: 47, loadMs: 57.6, CLS: 0, resourceCount: 3, consoleErrors: 0, networkErrors: 0, field CWV: `UNAVAILABLE`
- **Contact Sheet:** `/home/main/Desktop/Projects/Skills/frontend-skill/.formforge/benchmarks/runs/beta2-baseline/tasks/mp-saas-website/contact-sheet.png`

## 5. Refinement Effectiveness Experiments

### `mkt-saas-landing` — Refinement Loop (`CONVERGED`)
- **Coordination Mode:** Refinement orchestration uses real Chromium verification + real alpha.6 applyPatchTransaction + alpha.7 simulated-test agent turns.
- **Patch Committed:** true | **Pixel Diff MAD:** 4.364261316872428
- **Defects:** initial 28 → refined 0 (resolved: 28, introduced: 0)
- **Overall Score:** 77.8/100 → 97.8/100 (delta: 20)
- **Converged Appropriately:** true | **Regression Halt Test:** REGRESSION_DETECTED (halted=true)
- **Resource Report:** modelInputTokens=`UNAVAILABLE`, seal=`dceb5f8fe1840f5a2775b348a4efe43265e3e87d169d202dda50b0eafc5d88b8`
- **Side-by-Side:** `/home/main/Desktop/Projects/Skills/frontend-skill/.formforge/benchmarks/runs/beta2-baseline/tasks/mkt-saas-landing/refinement/initial-vs-refined.png`

## 6. Competitor Comparisons

### `mkt-saas-landing` — Track: `equal-budget`
- Track A compares outputs under equivalent single-directory evaluation conditions with identical Chromium viewports and rubric.
- **Side-by-Side:** `/home/main/Desktop/Projects/Skills/frontend-skill/.formforge/benchmarks/runs/beta2-baseline/tasks/mkt-saas-landing/competitors/competitor-side-by-side.png`

| Comparator | Category | Status | Overall | Overflow | WCAG Fails |
| --- | --- | --- | --- | --- | --- |
| Formforge v6.0.0-beta.2 (adaptive verified) | skill-and-runtime | `EVALUATED_REAL_BROWSER` | 97.8/100 | 0 | 0 |
| Baseline Generic Single-Shot Template (no Formforge) | baseline-workflow | `EVALUATED_REAL_BROWSER` | 79.7/100 | 0 | 2 |
| v0 (Vercel) | ai-website-builder | `UNAVAILABLE_IN_LOCAL_ENV` | UNAVAILABLE | — | — |
| Lovable | ai-website-builder | `UNAVAILABLE_IN_LOCAL_ENV` | UNAVAILABLE | — | — |
| Bolt.new (StackBlitz) | ai-website-builder | `UNAVAILABLE_IN_LOCAL_ENV` | UNAVAILABLE | — | — |
| Cursor Agent | ai-coding-agent | `UNAVAILABLE_IN_LOCAL_ENV` | UNAVAILABLE | — | — |
| Claude Code (without Formforge) | ai-coding-agent | `UNAVAILABLE_IN_LOCAL_ENV` | UNAVAILABLE | — | — |
| Human-Built Reference Implementation | human-reference | `UNAVAILABLE_IN_LOCAL_ENV` | UNAVAILABLE | — | — |

## 7. Resource Measurements
- Model Input Tokens: `UNAVAILABLE`
- Model Output Tokens: `UNAVAILABLE`
- Model Calls: `UNAVAILABLE`
- Wall Clock (ms): `61030`

## 8. Failures, Warnings & Honest Limitations
- Failures: None
- Warnings: None
- Controlled fixture results measure runtime verification and refinement plumbing; they do **not** establish universal aesthetic superiority over external tools or human designers.
- Multimodal visual quality and creative distinctiveness remain `UNAVAILABLE` unless an external visual evaluator report is supplied.

