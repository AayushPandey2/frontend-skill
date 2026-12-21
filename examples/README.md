# Formforge Example Projects & Pilot Artifacts (`v6.0.0-rc.1`)

These compact examples demonstrate Formforge's end-to-end developer workflows across greenfield marketing, existing-project redesign, multi-page navigation, and interactive dashboards.

> **Honesty & Provenance Disclosure:**
> - **No live LLM code generation was executed inside this offline repository.** Pilots A, D, and E reuse Formforge's deterministic controlled fixtures under [`benchmarks/fixtures/`](../benchmarks/fixtures/) and evaluate them via **real headless Chromium (`live-cdp`)**.
> - Pilot B includes a minimal real Vite + React + CSS sample project under [`existing-redesign/sample-project/`](existing-redesign/sample-project/) tested directly by `ff extract`, `ff route`, and scoped `ff handoff apply-patch`.
> - None of these examples were manually polished after generation and mislabeled as unmodified AI output.

| Pilot | Directory | Workflow Demonstrated | Source / Verification |
| --- | --- | --- | --- |
| **Pilot A** | [`greenfield-marketing/`](greenfield-marketing/README.md) | `doctor` → `route` → `tokens` → real Chromium `verify` | Controlled fixture `mkt-saas-landing` |
| **Pilot B** | [`existing-redesign/`](existing-redesign/README.md) | `extract` → `route` (redesign) → scoped `handoff apply-patch` | Minimal Vite + React + CSS sample project |
| **Pilot D** | [`multi-page-saas/`](multi-page-saas/README.md) | 3-route navigation, `history.back()`, 6-viewport responsive matrix | Controlled fixture `mp-saas-website` |
| **Pilot E** | [`interactive-dashboard/`](interactive-dashboard/README.md) | DOM/ARIA state transitions (time range, search, column sort) | Controlled fixture `app-analytics-dashboard` |

## Reproduce Locally

```bash
node skills/formforge/scripts/ff.mjs doctor --project . --json=false
node scripts/formforge.mjs benchmark run mkt-saas-landing --viewports full --json=false
node scripts/formforge.mjs benchmark run mp-saas-website --viewports full --json=false
node scripts/formforge.mjs benchmark run app-analytics-dashboard --viewports full --json=false
npm run test:beta3
```
