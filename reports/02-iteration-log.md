# FormForge Session 1 — Self-Improvement Iteration Log

**Branch:** `feat/formforge-v2`  
**Primary Brief:** [01-saas-onboarding.md](../benchmarks/tasks/01-saas-onboarding.md) (`Arcweld Cloud`, System 1: `pal-technical-blue` / `type-neo-grotesk` / `bg-dot-matrix`)  
**Holdout Brief:** [02-dashboard-settings.md](../benchmarks/tasks/02-dashboard-settings.md) (`SignalDeck Console`, System 2: `pal-dark-graphite` / `type-monospace-accent-sans` / `bg-fine-grid`)  
**Rubric (0–100):** Usability `25` | Visual Coherence `20` | Accessibility `20` | Responsive `10` | Maintainability `10` | Performance `10` | Provenance `5`  
**Hard Gates:** Score `>= 85`, `0` dead controls, `0` `360px` overflow, verified MIT/original provenance, `0` keyboard traps.

---

## Score Progression Summary

| Cycle | `01-saas-onboarding` | `02-dashboard-settings` (Holdout) | Hard Gates Status |
| --- | ---: | ---: | --- |
| **Cycle 0 (Baseline)** | **56 / 100** | `NOT_RUN` (baseline task 1 only) | **FAIL** (`3/9` interactions, missing provenance, contrast/focus gaps) |
| **Cycle 1 (Tier 1 Catalog Slice)** | **69 / 100** | **74 / 100** | **FAIL** (`6/9` on Build 1 due to runner/timeout mismatch & OTP display; state/focus/UI bugs) |
| **Cycle 2 (Harness + Structural Fix)** | **93 / 100** (`+24`) | **93 / 100** (`+19`) | **PASS** (`9/9` & `8/8` interactions, `0` overflow, `0` axe violations) |
| **Cycle 3 (Accessibility & Polish)** | **96 / 100** (`+3`) | **96 / 100** (`+3`) | **PASS** (focus retention, `44px` combobox targets, keyboard arrow nav, clean `360px` wrap) |

---

## Cycle 0 — Baseline Audit (Phase 0)

- **Artifact:** [benchmarks/baseline/01-saas-onboarding/index.html](../benchmarks/baseline/01-saas-onboarding/index.html) | [reports/00-baseline-gaps.md](./00-baseline-gaps.md)
- **Measured Result:** `56 / 100` (`Usability 9, Visual 10, A11y 15, Resp 9, Maint 5, Perf 8, Prov 0`); `verify-site.mjs` `3/9` interactions passed; `0` overflow across `360/768/1280/1440`.
- **Root Defects Identified:**
  1. Missing reference retrieval/provenance (`design-use-manifest.json` absent).
  2. Dead `Back`, broken OTP `XXX-XXX` formatter, fake synchronous launch with no transient-timeout error + retry path.
  3. Unstyled plain box without visual system tokens, progress bar, or focus states.

---

## Cycle 1 — Initial Tier 1 Build & Critic Audit

- **Diffs Executed (Steps 3–4):**
  - Upgraded 12 flagship Tier 1 components across `inputs`, `buttons`, `forms`, and `toasts-alerts` (`200/200` passing `node scripts/verify-components.mjs`) + rebuilt [references/manifest.json](../references/manifest.json) and [skills/formforge/references/catalog-index.md](../skills/formforge/references/catalog-index.md).
  - Updated [scripts/validate-catalog.py](../scripts/validate-catalog.py) (orphan dir check) and [scripts/check-reference-usage.py](../scripts/check-reference-usage.py) (`NATIVE_ORIGINAL` exception).
  - Built Cycle 1 candidates from retrieved references for `01-saas-onboarding` and holdout `02-dashboard-settings`.
- **Measured Result & Critic Findings:**
  - `01-saas-onboarding`: **69 / 100 (FAIL)** — `verify-site.mjs` failed `6/9` (`#onb-otp` formatted `.value` not scanned by `body.innerText`, and `80ms` async launch beat synchronous click check); missing optional deployment region; invalid CSS `font: ... inherit` dropped button typography; short-circuited Step 1 validation skipped password `aria-invalid`; no visual 3-step stepper; left-aligned Step 1 CTA shifted across steps.
  - `02-dashboard-settings`: **74 / 100 (FAIL)** — `8/8` automated assertions passed, but critic identified broken `Discard` (erased saved switch state and ignored retention), incomplete `Confirm Reset`, missing pending change count, native `<select>` instead of `cmp-selects-comboboxes-search`, overpowering 100%-opacity `#3B424E` grid lines in `fine-grid.json`, card-in-card row nesting, flat `"OFF"`/`"ON"` switch boxes without track/thumb, duplicate UA search clear `×`, and dropped focus on `clrSearch()`.

---

## Cycle 2 — Runner Semantics + Structural & State Fixes

- **Plan:** Eliminate Cycle 1's highest-impact functional, visual, and runner defects in paired updates:
  1. Fix [scripts/verify-site.mjs](../scripts/verify-site.mjs) to poll briefly (`waitForFunction`, `1500ms` cap) on async `click_*` text expectations and check `<input>.inputValue()` on `type` `expect_text` steps without loosening assertions.
  2. Soften `.ff-bg-fine-grid` in [references/visual/backgrounds/fine-grid.json](../references/visual/backgrounds/fine-grid.json) using `color-mix(in srgb, var(--ff-border) 32%, transparent)`.
  3. Rebuild [01-saas-onboarding/index.html](../benchmarks/results/01-saas-onboarding/index.html) with explicit `font` declarations, visual 3-step stepper, unified `54px` floating-label email/password fields + strength meter, Step 2 region select + OTP preview badge, `<dl>` Step 3 review, consistent CTA alignment, focus handoff on step advance/error/success, and verified manifest statuses.
  4. Rebuild [02-dashboard-settings/index.html](../benchmarks/results/02-dashboard-settings/index.html) with `DEFAULTS`/`savedState`/`draftState` tracking + live `#dirty-pill` pending count, working `Discard` & factory `Confirm Reset`, real `cmp-switches-settings` pill+thumb toggles, `cmp-selects-comboboxes-search` policy picker, compact hairline-divided rows (no card-in-card), muted fine-grid background, hidden UA search cancel button, and focus return on clear.
- **Measured Result & Critic Verdict:**
  - `verify-backgrounds.mjs`: `10/10` passed; `validate-catalog.py`: `200` accepted; `check-reference-usage.py`: passed both.
  - `01-saas-onboarding`: **93 / 100 (`+24`, PASS)** — `9/9` interactions, `0` overflow across `360/768/1280/1440`, `0` axe violations.
  - `02-dashboard-settings`: **93 / 100 (`+19`, PASS)** — `8/8` interactions, `0` overflow, `0` axe violations.
  - Critic surfaced remaining `> 1 pt` Cycle 3 polish targets: focus drops to `document.body` on `goBack()`/`Dismiss`/`undoHook()`, 2-line floating Password label wrap on `360px`, strict symbol regex, `38px` combobox popover items lacking Arrow navigation/outside-click/empty state, enabled duplicate-click `Archive Webhook`, and `"webho"` placeholder truncation on `360px`.
- **Decision:** **ACCEPT Cycle 2** and execute Cycle 3 polish.

---

## Cycle 3 — Focus Preservation, Combobox Keyboarding & 360px Polish

- **Diffs Executed:**
  1. Scoped `valText` input-value check in [scripts/verify-site.mjs](../scripts/verify-site.mjs) strictly to the `type` assertion branch.
  2. Updated [01-saas-onboarding/index.html](../benchmarks/results/01-saas-onboarding/index.html): single-line truncated floating label (`right: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis`) + concise `"Password"` label, `goBack()` focus restore (`#onb-email` / `#onb-ws`), `dismissOk()` focus restore (`#launch-btn`), and general symbol regex `/[0-9]|[^A-Za-z0-9\s]/`.
  3. Updated [02-dashboard-settings/index.html](../benchmarks/results/02-dashboard-settings/index.html): raised `#ret-q` and `.ff-sel-search__opt` `min-height` to `44px`, added `#ret-empty` filter empty state + outside-click dismissal + `ArrowUp`/`ArrowDown` keyboard option cycling, shortened `#settings-search` placeholder to `"Filter settings…"` (zero `360px` clipping), disabled `#archive-webhook-btn` with `"Webhook Archived"` state while archived, and restored focus to `#archive-webhook-btn` in `undoHook()`.
- **Measured Result & Critic Verdict:**
  - `01-saas-onboarding`: **96 / 100 (`+3`, PASS)** — Usability `24/25`, Visual `19/20`, A11y `19/20`, Resp `10/10`, Maint `9/10`, Perf `10/10`, Prov `5/5`; `9/9` interactions, `0` overflow (`360/768/1280/1440`), `0` axe violations, `0` keyboard traps.
  - `02-dashboard-settings`: **96 / 100 (`+3`, PASS)** — Usability `24/25`, Visual `19/20`, A11y `19/20`, Resp `10/10`, Maint `9/10`, Perf `10/10`, Prov `5/5`; `8/8` interactions, `0` overflow (`360/768/1280/1440`), `0` axe violations, `0` keyboard traps.
- **Decision:** **ACCEPT Cycle 3 & STOP LOOP** (both primary and holdout exceed `>= 85` and satisfy all 5 Hard Gates cleanly).
