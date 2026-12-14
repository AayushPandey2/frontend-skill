# V2 Component & Visual Motion Matrix (200 Core Slots: 40 Static + 160 Animated)

Each of the 20 core families maintains **2 static anchors + 8 animated variants** (`motion_class` in `static`, `state`, `gesture`, `scroll`, `data`, `ambient`). Variants are distinguished by interaction mechanism and functional role, never by recolors alone.

| Family | Static Slots (2) | Animated Slots (8) | Required Motion Evidence |
| --- | --- | --- | --- |
| `buttons` | primary, outline | spring press, animated CTA, ripple/fill, floating-action, loading morph, split dropdown, destructive confirm, icon/ghost | Activate once via click/keyboard; transform/fill/spinner state transition |
| `checkboxes` | outline, high-contrast | draw-on tick, spring check, indeterminate dash, card-selection border, checklist strike, filled pop, minimal tick, pill-selection fill | Checked/unchecked/mixed + Space + animated tick/stroke delta |
| `switches` | minimal, high-contrast | subtle-spring thumb, icon swap, settings slide, compact track, labeled morph, pending async spinner, large spring, theme toggle | `aria-checked` sync + measurable thumb `translateX` delta |
| `cards` | article, profile | expandable detail, feature lift, interactive reveal, list-item slide, media mask, metric update, pricing highlight, product/selectable | Real action destination + transform/clip/expand delta |
| `loaders` | reduced-motion, progress-bar | spinner ring, orbit dots, skeleton shimmer, determinate arc, button spinner, ring, inline bars, fullscreen veil | Active `@keyframes` under normal motion; `0` running under `reducedMotion` |
| `inputs` | plain, textarea | floating label, focus search, password reveal, OTP progression, inline validation, email chip, icon prefix, number pulse | Real value + label/border/transform delta |
| `radio-buttons` | vertical, card | filled indicator, high-contrast glide, horizontal pill, image choice overlay, minimal pop, outlined ring, pricing expand, segmented slide | Arrow key single-select + indicator scale/translate delta |
| `forms` | contact, sign-in | multi-step slide, newsletter bar, recovery flow, search-filter sync, settings panel, sign-up strength, checkout collapse, feedback slide | Valid/invalid submission + step/alert transform transition |
| `tooltips` | accessible-no-motion, icon-help | bottom slide, left slide, right slide, top slide, multiline scale, shortcut reveal, status swap, truncated expand | Escape + keyboard focus + transform scale/translate delta |
| `selects-comboboxes` | native, compact | anchored async, country unfold, custom glide, grouped expand, icon swap, multiselect pop, search filter, tag picker slide | Arrows/Enter/Escape + menu/indicator transform delta |
| `tabs-segments` | underline, boxed | count badge roll, icon shift, overflow handoff, pill slide, responsive swipe, scrollable track, segmented glide, vertical indicator | `aria-selected` + indicator/panel transform delta |
| `badges-chips` | status, tag | avatar chip reveal, category fill, count digit pop, notification dot pulse, outlined slide, priority shift, removable collapse, selectable fill | Real state change + scale/translate/clip delta |
| `toasts-alerts` | inline-alert, persistent-banner | error shake/disclosure, info slide, offline notice, progress bar, stacked enter, success pop, undo timer, warning expand | `role="status"`/`alert` + slide/progress transform delta |
| `dialogs-drawers` | alert-dialog, confirm | bottom sheet snap, command palette scale, destructive confirm, form modal, fullscreen fade/zoom, media lightbox, onboarding step, side drawer slide | `showModal()`/Escape/focus restore + dialog scale/translate delta |
| `menus-popovers` | action-menu, keyboard-menu | context menu reveal, date popover, filter unfold, nested slide, overflow scale, profile menu pop, share sheet, workspace switcher | Keyboard navigation + outside close + transform delta |
| `accordions` | disclosure, faq | borderless glide, card reveal, compact slide, mobile collapse, multi-open marker, nested mask, settings panel, single-open chevron | `aria-expanded` + chevron `rotate` / panel reveal delta |
| `sliders-steppers` | range, discrete | dual-range fill, labeled-scale tick, quantity digit pop, rating scale pop, step-indicator path, timeline scrub, vertical thumb, volume bar | Clamped keyboard value + thumb/fill transform delta |
| `navigation-primitives` | nav-link, breadcrumb | back link arrow shift, bottom-nav highlight, jump link glide, mobile hamburger morph, overflow indicator, pagination pop, sidebar marker, step-nav glide | Real links/targets + active indicator/drawer transform delta |
| `file-date-controls` | file-picker, date-picker | attachment pop, avatar upload scale, calendar month slide, date range fill, drop-zone dash/lift, image preview mask, time wheel, upload queue slide | Real file/date state + progress/slide transform delta |
| `feedback-identity` | avatar, empty-state | avatar-group expand, copy-feedback check pop, divider hairline shimmer, error-state reveal, no-results bounce, online-indicator pulse, progress-meter fill, rating pop | Real state binding + transform/stroke delta |

## Candidate Scoring Rubric (100 Points)
- Behavior & semantics: `20` | Visual craft: `20` | State-specific motion (or static restraint clarity for static cohort): `20` | Accessibility: `15` | Responsive: `10` | Performance: `10` | Adaptability & provenance: `5`.
