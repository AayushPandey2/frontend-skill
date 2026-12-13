# Report 01 — Phase 1 Source-by-Source Research & Acquisition Registry

Snapshot Date: `2026-12-13`  
Primary Code Source Verified: `https://github.com/uiverse-io/galaxy` at pinned commit `adbd2adde0a299a3956ea288fb444ec01891ca41` (`MIT License`, [uiverse-galaxy-MIT-LICENSE.txt](../references/licenses/uiverse-galaxy-MIT-LICENSE.txt)).

## Summary Across All 10 Named Sources

| Source | Official URL | Access Outcome | Inspected Scope | Code Available? | License / Provenance Policy | Catalog Role | Report |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Uiverse / Galaxy | `https://github.com/uiverse-io/galaxy` | **Full MIT Clone** | 3,802 local HTML+CSS items audited; filtered down to clean self-contained pool across all 11 folders | **Yes** (`UPSTREAM_MIT_ADAPTED`) | MIT (`Copyright (c) 2023 Uiverse.io`); raw SHA-256 + commit pinned | Source components (`buttons`, `checkboxes`, `switches`, `cards`, `loaders`, `inputs`, `radio-buttons`, `forms`, `tooltips`, `toasts-alerts`) + CSS patterns | [uiverse.md](../references/sources/uiverse.md) |
| Dribbble | `https://dribbble.com/` | Index / search only | Component state taxonomies & control styling patterns | No | Copyright creators (`ORIGINAL_ADAPTATION` only) | Button/checkbox/tooltip visual direction | [dribbble.md](../references/sources/dribbble.md) |
| Awwwards | `https://www.awwwards.com/websites/` | Partial / index only | Editorial typography, grid asymmetry, scroll rhythm | No | Proprietary sites (`ORIGINAL_ADAPTATION` only) | Editorial & expressive layout/motion framing | [awwwards.md](../references/sources/awwwards.md) |
| Behance | `https://www.behance.net/` | Index & case descriptions | Grid documentation & pairing principles | No | Proprietary creators (`ORIGINAL_ADAPTATION` only) | Grid & typography structure | [behance.md](../references/sources/behance.md) |
| Mobbin | `https://mobbin.com/` | Public index only (gated full lib) | Mobile onboarding, settings, navigation conventions | No | Proprietary app screenshots (`ORIGINAL_ADAPTATION` only) | Onboarding & mobile flow contracts | [mobbin.md](../references/sources/mobbin.md) |
| ScreensDesign | `https://screensdesign.com/` | Public guides only (explorer placeholder) | Flow guides (`web-onboardings` placeholder; no videos watched) | No | Proprietary (`ORIGINAL_ADAPTATION`; motion `UNVERIFIED` upstream) | Mobile onboarding & reduced-motion choreography | [screensdesign.md](../references/sources/screensdesign.md) |
| Land-book | `https://land-book.com/` | Category index only | Minimal editorial portfolio rhythm & section structure | No | Proprietary showcases (`ORIGINAL_ADAPTATION` only) | Editorial & minimal layout presets | [land-book.md](../references/sources/land-book.md) |
| SaaSFrame | `https://www.saasframe.io/` | Partial free index | Pattern matrix covering tabs, selects, modals, drawers, accordions, banners | No | Proprietary / paid kits (`ORIGINAL_ADAPTATION` only) | Enterprise UI primitive roles & workflows | [saasframe.md](../references/sources/saasframe.md) |
| Saaspo | `https://saaspo.com/` | Public directory / tags | SaaS hero + tab preview + dark mode conventions | No | Proprietary external SaaS (`ORIGINAL_ADAPTATION` only) | Product-led & dark ops direction | [saaspo.md](../references/sources/saaspo.md) |
| One Page Love | `https://onepagelove.com/` | Public directory | Single-page section cadence & typeface pairing classifications | No | Per-author external licenses (`ORIGINAL_ADAPTATION` only) | Section recipes & 10 typography systems | [onepagelove.md](../references/sources/onepagelove.md) |

## Honest Source Gaps & Compliance
1. Only `uiverse-io/galaxy` provides verified MIT source files across 10 component folders (`Buttons`, `Checkboxes`, `Toggle-switches`, `Cards`, `loaders`, `Inputs`, `Radio-buttons`, `Forms`, `Tooltips`, `Notifications`) plus `Patterns`.
2. Even within MIT Galaxy, a large share of raw files fail WCAG contrast, lack `:focus-visible`, omit `@media (prefers-reduced-motion: reduce)`, hide inputs with `display: none`, hardcode global selectors (`.button`, `.card`), or omit real JavaScript state behavior. Therefore, upstream files are preserved verbatim under `source/upstream.html` ONLY when directly selected, while `adapted/` enforces Formforge scoping (`.ff-*`), semantic tokens, accessibility, and real interactions.
3. For the remaining 10 UI primitive families (`selects-comboboxes`, `tabs-segments`, `badges-chips`, `dialogs-drawers`, `menus-popovers`, `accordions`, `sliders-steppers`, `navigation-primitives`, `file-date-controls`, `feedback-identity`) not housed in `uiverse-io/galaxy`, zero code was fabricated or scraped from paywalled sites; all 100 variants are engineered natively using W3C ARIA Authoring Practices Guide + native `<dialog>`/`popover`/`<details>` semantics and explicitly tagged `ORIGINAL_ADAPTATION`.
4. Zero third-party gallery screenshots, paid templates, or unlicensed font files were downloaded or redistributed.
