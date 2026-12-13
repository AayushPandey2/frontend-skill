# Portable Reference Catalog Index

Compact offline/standalone index of Formforge visual systems and UI primitive families.
When executing inside the source repository, query live local implementations via `scripts/retrieve-references.py` and verify integration with `scripts/check-reference-usage.py`.

Source MIT Archive: [Uiverse Galaxy](https://github.com/uiverse-io/galaxy) · Accessibility Contract: [W3C WAI-ARIA APG](https://www.w3.org/WAI/ARIA/apg/patterns/)

## Mandatory Runtime Retrieval Command

```sh
python3 scripts/retrieve-references.py --brief "SaaS billing landing" --direction product-led --families buttons,tabs-segments,cards,forms,accordions --top 3
```

## Component Families (20 active families, 200 accepted primitives)

| Family | Approved IDs |
| --- | --- |
| `accordions` (10) | `cmp-accordions-borderless`, `cmp-accordions-card`, `cmp-accordions-compact`, `cmp-accordions-disclosure`, `cmp-accordions-faq`, `cmp-accordions-mobile`, `cmp-accordions-multi-open`, `cmp-accordions-nested`, `cmp-accordions-settings`, `cmp-accordions-single-open` |
| `badges-chips` (10) | `cmp-badges-chips-avatar-chip`, `cmp-badges-chips-category`, `cmp-badges-chips-count`, `cmp-badges-chips-notification-dot`, `cmp-badges-chips-outlined`, `cmp-badges-chips-priority`, `cmp-badges-chips-removable`, `cmp-badges-chips-selectable`, `cmp-badges-chips-status`, `cmp-badges-chips-tag` |
| `buttons` (10) | `cmp-buttons-animated-cta`, `cmp-buttons-destructive`, `cmp-buttons-floating-action`, `cmp-buttons-ghost`, `cmp-buttons-icon`, `cmp-buttons-loading`, `cmp-buttons-outline`, `cmp-buttons-primary`, `cmp-buttons-secondary`, `cmp-buttons-split` |
| `cards` (10) | `cmp-cards-article`, `cmp-cards-feature`, `cmp-cards-interactive`, `cmp-cards-list-item`, `cmp-cards-media`, `cmp-cards-metric`, `cmp-cards-pricing`, `cmp-cards-product`, `cmp-cards-profile`, `cmp-cards-selectable` |
| `checkboxes` (10) | `cmp-checkboxes-card-selection`, `cmp-checkboxes-checklist`, `cmp-checkboxes-dense-table`, `cmp-checkboxes-draw-on`, `cmp-checkboxes-filled`, `cmp-checkboxes-high-contrast`, `cmp-checkboxes-indeterminate`, `cmp-checkboxes-minimal`, `cmp-checkboxes-outline`, `cmp-checkboxes-pill-selection` |
| `dialogs-drawers` (10) | `cmp-dialogs-drawers-alert-dialog`, `cmp-dialogs-drawers-bottom-sheet`, `cmp-dialogs-drawers-command-palette`, `cmp-dialogs-drawers-confirm`, `cmp-dialogs-drawers-destructive`, `cmp-dialogs-drawers-form`, `cmp-dialogs-drawers-fullscreen`, `cmp-dialogs-drawers-media`, `cmp-dialogs-drawers-onboarding`, `cmp-dialogs-drawers-side-drawer` |
| `feedback-identity` (10) | `cmp-feedback-identity-avatar`, `cmp-feedback-identity-avatar-group`, `cmp-feedback-identity-copy-feedback`, `cmp-feedback-identity-divider`, `cmp-feedback-identity-empty-state`, `cmp-feedback-identity-error-state`, `cmp-feedback-identity-no-results`, `cmp-feedback-identity-online-indicator`, `cmp-feedback-identity-progress-meter`, `cmp-feedback-identity-rating` |
| `file-date-controls` (10) | `cmp-file-date-controls-attachment`, `cmp-file-date-controls-avatar-upload`, `cmp-file-date-controls-calendar`, `cmp-file-date-controls-date-picker`, `cmp-file-date-controls-date-range`, `cmp-file-date-controls-drop-zone`, `cmp-file-date-controls-file-picker`, `cmp-file-date-controls-image-preview`, `cmp-file-date-controls-time-picker`, `cmp-file-date-controls-upload-queue` |
| `forms` (10) | `cmp-forms-checkout`, `cmp-forms-contact`, `cmp-forms-feedback`, `cmp-forms-multi-step`, `cmp-forms-newsletter`, `cmp-forms-recovery`, `cmp-forms-search-filter`, `cmp-forms-settings`, `cmp-forms-sign-in`, `cmp-forms-sign-up` |
| `inputs` (10) | `cmp-inputs-email`, `cmp-inputs-floating-label`, `cmp-inputs-icon-prefix`, `cmp-inputs-inline-validation`, `cmp-inputs-number`, `cmp-inputs-otp`, `cmp-inputs-password`, `cmp-inputs-plain`, `cmp-inputs-search`, `cmp-inputs-textarea` |
| `loaders` (10) | `cmp-loaders-button`, `cmp-loaders-determinate`, `cmp-loaders-dots`, `cmp-loaders-fullscreen`, `cmp-loaders-inline`, `cmp-loaders-progress-bar`, `cmp-loaders-reduced-motion`, `cmp-loaders-ring`, `cmp-loaders-skeleton`, `cmp-loaders-spinner` |
| `menus-popovers` (10) | `cmp-menus-popovers-action-menu`, `cmp-menus-popovers-context-menu`, `cmp-menus-popovers-date-popover`, `cmp-menus-popovers-filter`, `cmp-menus-popovers-keyboard-menu`, `cmp-menus-popovers-nested`, `cmp-menus-popovers-overflow`, `cmp-menus-popovers-profile`, `cmp-menus-popovers-share`, `cmp-menus-popovers-workspace` |
| `navigation-primitives` (10) | `cmp-navigation-primitives-back-link`, `cmp-navigation-primitives-bottom-nav`, `cmp-navigation-primitives-breadcrumb`, `cmp-navigation-primitives-jump-link`, `cmp-navigation-primitives-mobile-hamburger`, `cmp-navigation-primitives-nav-link`, `cmp-navigation-primitives-overflow-nav`, `cmp-navigation-primitives-pagination`, `cmp-navigation-primitives-sidebar-item`, `cmp-navigation-primitives-step-nav` |
| `radio-buttons` (10) | `cmp-radio-buttons-card`, `cmp-radio-buttons-filled`, `cmp-radio-buttons-high-contrast`, `cmp-radio-buttons-horizontal`, `cmp-radio-buttons-image-choice`, `cmp-radio-buttons-minimal`, `cmp-radio-buttons-outlined`, `cmp-radio-buttons-pricing-option`, `cmp-radio-buttons-segmented`, `cmp-radio-buttons-vertical` |
| `selects-comboboxes` (10) | `cmp-selects-comboboxes-async`, `cmp-selects-comboboxes-compact`, `cmp-selects-comboboxes-country`, `cmp-selects-comboboxes-custom`, `cmp-selects-comboboxes-grouped`, `cmp-selects-comboboxes-icon`, `cmp-selects-comboboxes-multiselect`, `cmp-selects-comboboxes-native`, `cmp-selects-comboboxes-search`, `cmp-selects-comboboxes-tag-picker` |
| `sliders-steppers` (10) | `cmp-sliders-steppers-discrete`, `cmp-sliders-steppers-dual-range`, `cmp-sliders-steppers-labeled-scale`, `cmp-sliders-steppers-quantity`, `cmp-sliders-steppers-range`, `cmp-sliders-steppers-rating`, `cmp-sliders-steppers-step-indicator`, `cmp-sliders-steppers-timeline-scrub`, `cmp-sliders-steppers-vertical`, `cmp-sliders-steppers-volume` |
| `switches` (10) | `cmp-switches-compact`, `cmp-switches-high-contrast`, `cmp-switches-icon`, `cmp-switches-labeled`, `cmp-switches-large`, `cmp-switches-minimal`, `cmp-switches-pending`, `cmp-switches-settings`, `cmp-switches-subtle-spring`, `cmp-switches-theme` |
| `tabs-segments` (10) | `cmp-tabs-segments-boxed`, `cmp-tabs-segments-count`, `cmp-tabs-segments-icon`, `cmp-tabs-segments-overflow`, `cmp-tabs-segments-pill`, `cmp-tabs-segments-responsive`, `cmp-tabs-segments-scrollable`, `cmp-tabs-segments-segmented`, `cmp-tabs-segments-underline`, `cmp-tabs-segments-vertical` |
| `toasts-alerts` (10) | `cmp-toasts-alerts-error`, `cmp-toasts-alerts-info`, `cmp-toasts-alerts-inline-alert`, `cmp-toasts-alerts-offline`, `cmp-toasts-alerts-persistent-banner`, `cmp-toasts-alerts-progress`, `cmp-toasts-alerts-stacked`, `cmp-toasts-alerts-success`, `cmp-toasts-alerts-undo`, `cmp-toasts-alerts-warning` |
| `tooltips` (10) | `cmp-tooltips-accessible-no-motion`, `cmp-tooltips-bottom`, `cmp-tooltips-icon-help`, `cmp-tooltips-left`, `cmp-tooltips-multiline`, `cmp-tooltips-right`, `cmp-tooltips-shortcut`, `cmp-tooltips-status`, `cmp-tooltips-top`, `cmp-tooltips-truncated-text` |

## Visual Design Registries (10 entries each)

- **Design Directions**: `dir-commerce`, `dir-dashboard`, `dir-documentation`, `dir-editorial`, `dir-expressive`, `dir-immersive`, `dir-minimal`, `dir-mobile`, `dir-product-led`, `dir-technical`
- **Palettes (WCAG AA >= 4.5:1)**: `pal-botanical`, `pal-dark-graphite`, `pal-deep-violet`, `pal-industrial`, `pal-ink-and-paper`, `pal-ocean`, `pal-quiet-monochrome`, `pal-rose-editorial`, `pal-technical-blue`, `pal-warm-editorial`
- **Typography Systems**: `type-condensed-display-neutral`, `type-display-serif-text-serif`, `type-editorial-serif-sans`, `type-geometric-sans`, `type-humanist-sans`, `type-monospace-accent-sans`, `type-neo-grotesk`, `type-rounded-sans`, `type-slab-sans`, `type-system-native`
- **Backgrounds (CSS-native)**: `bg-concentric-rings`, `bg-diagonal-hatching`, `bg-dot-matrix`, `bg-fine-grid`, `bg-layered-mesh`, `bg-monochrome-grain`, `bg-radial-halo`, `bg-soft-corner-glow`, `bg-subtle-checker`, `bg-topographic-lines`
- **Layouts**: `lay-bento-feature`, `lay-catalog`, `lay-centered-visual-below`, `lay-documentation`, `lay-editorial-asymmetric`, `lay-image-first-immersive`, `lay-minimal-one-page`, `lay-modular-dashboard`, `lay-product-led-split`, `lay-typographic-feature`
- **Motion Primitives**: `mot-button-press`, `mot-checkbox-draw`, `mot-dialog-enter`, `mot-hover-feedback`, `mot-loading-progress`, `mot-menu-popover`, `mot-scroll-reveal`, `mot-tab-indicator`, `mot-toggle-thumb`, `mot-tooltip-reveal`
