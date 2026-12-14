# V2 Causal Diagnosis — Non-Use, Static Slop & Missing Motion Evidence

**Date:** 2026-12-14  
**Scope:** Audited [skills/formforge/SKILL.md](../skills/formforge/SKILL.md), `runtime/`, `scripts/`, [references/manifest.json](../references/manifest.json) (`200` accepted components across `20` families), and `9` existing benchmark sites in `benchmarks/results/`.

---

## 1. Empirical Measurements (Before V2 Upgrade)

### A. Catalog Motion Deficit (`23 / 200` real motion vs. `160 / 200` V2 target)
Scanning `references/components/*/*/adapted/component.css` with `@media (prefers-reduced-motion: reduce)` stripped reveals that **88.5% of the catalog (`177 / 200`) lacked real CSS transition/transform/keyframe/clip-path/stroke motion**:

| Family | Real Motion Before V2 | Static / No Motion | V2 Target (`2` Static / `8` Animated) |
| --- | ---: | ---: | --- |
| `accordions` | 0 | 10 | 2 static / 8 animated |
| `badges-chips` | 0 | 10 | 2 static / 8 animated |
| `buttons` | 6 | 4 | 2 static / 8 animated |
| `cards` | 0 | 10 | 2 static / 8 animated |
| `checkboxes` | 1 | 9 | 2 static / 8 animated |
| `dialogs-drawers` | 0 | 10 | 2 static / 8 animated |
| `feedback-identity` | 0 | 10 | 2 static / 8 animated |
| `file-date-controls` | 0 | 10 | 2 static / 8 animated |
| `forms` | 0 | 10 | 2 static / 8 animated |
| `inputs` | 1 | 9 | 2 static / 8 animated |
| `loaders` | 10 | 0 | 2 static / 8 animated |
| `menus-popovers` | 0 | 10 | 2 static / 8 animated |
| `navigation-primitives` | 0 | 10 | 2 static / 8 animated |
| `radio-buttons` | 0 | 10 | 2 static / 8 animated |
| `selects-comboboxes` | 0 | 10 | 2 static / 8 animated |
| `sliders-steppers` | 0 | 10 | 2 static / 8 animated |
| `switches` | 5 | 5 | 2 static / 8 animated |
| `tabs-segments` | 0 | 10 | 2 static / 8 animated |
| `toasts-alerts` | 0 | 10 | 2 static / 8 animated |
| `tooltips` | 0 | 10 | 2 static / 8 animated |
| **Total** | **23** | **177** | **40 static / 160 animated** |

### B. Missing V2 Metadata & Runtime Artifacts (`0 / 9` benchmark sites compliant)
1. **No V2 catalog motion metadata:** `metadata.json` across all 200 entries lacked `version`, `motion_class` (`static|state|gesture|scroll|data|ambient`), `motion_intensity`, `event_trigger`, `duration_ms`, `easing`, `interruption_safe`, `reduced_motion_path`, `fallback_path`, and `version_hash`.
2. **No structured V2 audit workspace:** `0 / 9` sites in `benchmarks/results/` (`T1`–`T6`, `01-saas-onboarding`, `02-dashboard-settings`, `post-fix-proof`) emitted the V2 contract chain (`brief.json` → `design-concepts.json` → `ui-inventory.json` → `reference-plan.json` → `reference-usage.json` → `audit-results.json`).
3. **No motion trace verification:** [scripts/verify-site.mjs](../scripts/verify-site.mjs) checked `reducedMotion.pass` (`runningAnimations === 0` under reduce) and DOM text assertions, but never sampled **before / mid-transition / settled** computed transforms or animated properties to prove motion actually happened.
4. **No cross-brief novelty signature comparator:** Repeated palettes (`pal-technical-blue` + `bg-dot-matrix` appeared in `01-saas-onboarding`, `T1-saas-landing`, and `post-fix-proof`) and layout silhouettes were not tracked mechanically across unrelated briefs.
5. **Advisory Markdown vs. Executable Enforcement:** [skills/formforge/SKILL.md](../skills/formforge/SKILL.md) is portable Markdown; where host environments cannot run scripts, rules remain advisory and MUST be labeled as weaker manual fallback rather than claiming automated enforcement.

---

## 2. Causal Gap Classification & Shortest-Path Fixes

| Gap Class | Observed Frequency | Concrete V2 Fix |
| --- | --- | --- |
| Omitted motion in catalog | `177 / 200` components | Upgrade all 20 families to explicit **2 static + 8 animated** (`40` static / `160` animated) with real transform/clip-path/stroke/scale/translate motion + `reduced_motion` fallback, validated by [scripts/validate-catalog.py](../scripts/validate-catalog.py). |
| Missing V2 metadata & index | `200 / 200` components | Add V2 fields (`motion_class`, `motion_intensity`, `event_trigger`, `duration_ms`, `easing`, `interruption_safe`, `version`, `version_hash`, `fallback_path`) and rebuild [references/manifest.json](../references/manifest.json) via [scripts/build-index.py](../scripts/build-index.py). |
| Unverified usage / hash / coverage | `9 / 9` benchmarks | Add `scripts/resolve-references` and `scripts/verify-usage` enforcing `brief.json`..`reference-usage.json`, source SHA-256 verification, symbol/mechanism reachability, and `>=90%` verified eligible coverage. |
| Unproven motion execution | `9 / 9` benchmarks | Add Playwright `scripts/audit-motion.mjs` sampling **before / mid-transition / settled** transforms/states + interruption stability + `reducedMotion: 'reduce'` presentation into `audit-results.json`. |
| Cross-brief sameness | `3 / 9` benchmarks shared `pal-technical-blue` + `bg-dot-matrix` | Add `scripts/compare-benchmarks.py` extracting structural signatures and flagging unsupported visual cloning across unrelated briefs. |
| Untested negative gates | `0` negative V2 tests | Add `tests/test_v2_enforcement.py` proving dead imports, comment-only markers, stale hashes, invalid IDs, no-op animated claims, and cloned signatures are mechanically rejected. |
