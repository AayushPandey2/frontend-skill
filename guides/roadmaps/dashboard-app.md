# Roadmap: Dashboard App (`dashboard-app`)

- **Slug:** `dashboard-app`
- **Minimum Integrated Components (`min_components`):** `6`
- **Required Families:** `navigation-primitives`, `cards`, `inputs`, `selects-comboboxes`, `switches`, `dialogs-drawers`, `toasts-alerts`

## 1. Visual Direction & Atmosphere
- **Canvas & Surface:** High-legibility operational ground (`pal-dark-graphite` `#101114` or `pal-technical-blue` `#F4F7FB`) with subtle `fine-grid` (`color-mix` muted lines) or tonal rail separation.
- **Anti-Card-in-Card Rule:** Never nest rounded boxes inside rounded boxes unnecessarily. Use clean hairline dividers inside panels, `1px` crisp borders, and `8px–10px` structural radii.

## 2. Mandatory Component Quota
Pull and adapt at least **6 components** from `references/components/`:
1. `navigation-primitives` (app rail / workspace header with breadcrumbs or section tabs)
2. `cards` (KPI / telemetry summary cards with `tabular-nums`)
3. `inputs` (clearable filter search input with `Escape` reset)
4. `selects-comboboxes` (searchable filter/region/policy combobox with keyboard arrow navigation)
5. `switches` (accessible `role="switch"` track+thumb preference toggles)
6. `dialogs-drawers` + `toasts-alerts` (confirmation modal `<dialog>` for destructive/bulk actions + live undo/status toast)

## 3. Typography Pairing Mandate
Must load and apply explicit non-default webfonts via `<link>` or `@import`:
- **Option A (Operational Console):** Display `Space Grotesk` or `Syne` (Display headings only) + Body `Plus Jakarta Sans` + Mono `JetBrains Mono`
- **Option B (Technical Precision):** Display `Outfit` + Body `DM Sans` + Mono `IBM Plex Mono`
- **Scale & Tuning:** Section `h1` `clamp(1.6rem, 2.8vw, 2.25rem)`, `letter-spacing: -0.025em`; metadata/status chips in Mono `12px` uppercase; `font-variant-numeric: tabular-nums` mandatory on all counters, timestamps, and KPIs.

## 4. Layout Rhythm & Anti-Sameness Rules
- **Pacing:** Asymmetric workspace header (title + live pending/dirty counter + primary action) -> filterable control/data surface -> interactive table or setting rows with explicit empty state + state snapshot (`Save` / `Discard` / `Reset`).
- **Breakpoints (`360px`, `768px`, `1280px`, `1440px`):** Responsive wrap at `360px`, zero clipping of placeholders or headers, focus return on modal close/undo, `prefers-reduced-motion` support.

## 5. Step-by-Step Build Sequence
1. Classify request as `dashboard-app`.
2. Write `design-tokens.css` locking dark/light operational palette, muted drafting grid, and `@import` webfonts.
3. Read `adapted/` + `README.md` for >= 6 components across `navigation-primitives`, `cards`, `inputs`, `selects-comboboxes`, `switches`, `dialogs-drawers`, `toasts-alerts`.
4. Implement real draft/saved/reset state model + working filters, modal, switches, and undo toast.
5. Emit `design-use-manifest.json` with `roadmap: "dashboard-app"`, `fonts`, and exact component paths.
