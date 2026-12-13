# Report 02 — Phase 2 Component Catalog, Provenance & Verification

Generated: `2026-12-13` · Catalog Manifest: [`references/manifest.json`](../references/manifest.json) · MIT Archive License: [`uiverse-galaxy-MIT-LICENSE.txt`](../references/licenses/uiverse-galaxy-MIT-LICENSE.txt)

## Summary Coverage Matrix (20 Families × 10 Approved Primitives = 200 / 200)

Every entry contains distinct HTML & normalized CSS (verified zero duplicates per family via [`scripts/validate-catalog.py`](../scripts/validate-catalog.py)), scoped `.ff-*` selectors, semantic tokens, light + dark preview stages (`preview/index.html` + `preview/preview.png`), and real Playwright + `axe-core` verification (`360px` & `1280px` zero overflow, `axe_critical_serious: 0`, working interaction triggers, keyboard focus, and `@media (prefers-reduced-motion: reduce)`).

| Family | Approved / Target | Provenance Type | Upstream Source Repo / Reference | Average Score | Used in Benchmarks |
| --- | ---: | --- | --- | ---: | ---: |
| `buttons` | 10 / 10 | `UPSTREAM_MIT_ADAPTED` | `uiverse-io/galaxy` (`Buttons/`, commit `adbd2adde0`) | 99.0 | 3 (`primary`, `animated-cta`) |
| `checkboxes` | 10 / 10 | `UPSTREAM_MIT_ADAPTED` | `uiverse-io/galaxy` (`Checkboxes/`, commit `adbd2adde0`) | 99.0 | 4 |
| `switches` | 10 / 10 | `UPSTREAM_MIT_ADAPTED` | `uiverse-io/galaxy` (`Toggle-switches/`, commit `adbd2adde0`) | 99.0 | 1 |
| `cards` | 10 / 10 | `UPSTREAM_MIT_ADAPTED` | `uiverse-io/galaxy` (`Cards/`, commit `adbd2adde0`) | 99.0 | 3 |
| `loaders` | 10 / 10 | `UPSTREAM_MIT_ADAPTED` | `uiverse-io/galaxy` (`loaders/`, commit `adbd2adde0`) | 99.0 | 0 (available for async flows) |
| `inputs` | 10 / 10 | `UPSTREAM_MIT_ADAPTED` | `uiverse-io/galaxy` (`Inputs/`, commit `adbd2adde0`) | 99.0 | 3 |
| `radio-buttons` | 10 / 10 | `UPSTREAM_MIT_ADAPTED` | `uiverse-io/galaxy` (`Radio-buttons/`, commit `adbd2adde0`) | 99.0 | 1 |
| `forms` | 10 / 10 | `UPSTREAM_MIT_ADAPTED` | `uiverse-io/galaxy` (`Forms/`, commit `adbd2adde0`) | 99.0 | 1 |
| `tooltips` | 10 / 10 | `UPSTREAM_MIT_ADAPTED` | `uiverse-io/galaxy` (`Tooltips/`, commit `adbd2adde0`) | 99.0 | 2 |
| `toasts-alerts` | 10 / 10 | `UPSTREAM_MIT_ADAPTED` | `uiverse-io/galaxy` (`Notifications/`, commit `adbd2adde0`) | 99.0 | 4 |
| `selects-comboboxes` | 10 / 10 | `ORIGINAL_ADAPTATION` | W3C APG Combobox & SaaSFrame patterns | 99.0 | 1 |
| `tabs-segments` | 10 / 10 | `ORIGINAL_ADAPTATION` | W3C APG Tabs & Saaspo hero switchers | 99.0 | 3 |
| `badges-chips` | 10 / 10 | `ORIGINAL_ADAPTATION` | SaaSFrame filter chips & status badges | 99.0 | 4 |
| `dialogs-drawers` | 10 / 10 | `ORIGINAL_ADAPTATION` | Modern Web Guidance native `<dialog>` + APG Modal | 99.0 | 4 |
| `menus-popovers` | 10 / 10 | `ORIGINAL_ADAPTATION` | Modern Web Guidance Menu + APG Menu Button | 99.0 | 2 |
| `accordions` | 10 / 10 | `ORIGINAL_ADAPTATION` | Native HTML `<details>`/`<summary>` + SaaSFrame FAQ | 99.0 | 2 |
| `sliders-steppers` | 10 / 10 | `ORIGINAL_ADAPTATION` | W3C APG Slider & Commerce/Onboarding steppers | 99.0 | 2 |
| `navigation-primitives` | 10 / 10 | `ORIGINAL_ADAPTATION` | Mobbin navigation & WCAG landmarks | 99.0 | 4 |
| `file-date-controls` | 10 / 10 | `ORIGINAL_ADAPTATION` | Native HTML date/file controls & Mobbin intake | 99.0 | 3 |
| `feedback-identity` | 10 / 10 | `ORIGINAL_ADAPTATION` | SaaSFrame empty states & copy feedback | 99.0 | 3 |
| **Total** | **200 / 200** | **100 MIT + 100 Original** | **20 families × 10 verified roles** | **99.0** | **45 unique components exercised** |

## Honest Notes & Remediation Log
- Initial build of `cmp-file-date-controls-file-picker` failed visual polish inspection during Iteration 1 critique due to an outer border framing `<input type="file">`. Updated to `::file-selector-button` styling and re-synced its preview + `adapted_sha256`.
- Component previews execute vanilla JS and CSS without external JS runtime dependencies or frameworks (React/Vue wrappers are documented adaptation targets left to consuming apps).
