# Roadmap: E-Commerce Store (`ecommerce-store`)

- **Slug:** `ecommerce-store`
- **Minimum Integrated Components (`min_components`):** `5`
- **Required Families:** `navigation-primitives`, `cards`, `badges-chips`, `radio-buttons`, `buttons`, `dialogs-drawers`, `toasts-alerts`

## 1. Visual Direction & Atmosphere
- **Canvas & Surface:** Warm editorial studio paper (`#F6F3EC` / `#FAF8F4`) with deep charcoal ink (`#171614`) and one confident brand accent (e.g., terracotta `#B4432C` or forest `#1B4D3E`). Layer inline grain (`feTurbulence` or subtle tonal stepping) so product frames pop cleanly.
- **Framing:** Architectural `2px–6px` image/card corners with hairline frames instead of bubbly generic SaaS shadows.

## 2. Mandatory Component Quota
Pull and adapt at least **5 components** from `references/components/`:
1. `navigation-primitives` (store header with live cart count badge + category filter bar)
2. `cards` (product cards with quick-variant / hover-swap state and price alignment)
3. `badges-chips` (collection/material tags & stock indicator chips)
4. `radio-buttons` (tactile size / finish / colorway swatch selector group)
5. `buttons` + `dialogs-drawers` + `toasts-alerts` (Add-to-Bag tactile CTA + slide-over cart drawer with live subtotal + undo/added toast)

## 3. Typography Pairing Mandate
Must load and apply explicit non-default webfonts via `<link>` or `@import`:
- **Option A (Boutique Editorial):** Display `Fraunces` + Body `DM Sans` + Mono `IBM Plex Mono`
- **Option B (Architectural Object):** Display `Instrument Serif` + Body `Plus Jakarta Sans` + Mono `Space Mono`
- **Scale & Tuning:** Hero `h1` `clamp(2.5rem, 5.5vw, 4.75rem)`, `line-height: 0.95`, `letter-spacing: -0.03em`; prices and SKU specs in `tabular-nums`.

## 4. Layout Rhythm & Anti-Sameness Rules
- **Pacing:** Editorial hero lookbook split -> live filterable catalog grid (varying 2-col featured + 3-col catalog cadence) -> interactive variant selector -> slide-over cart drawer with quantity `+`/`-` and empty-bag state.
- **Breakpoints (`360px`, `768px`, `1280px`, `1440px`):** `1` column at `360px`, `2` columns at `768px`, `3` columns at `1280px+`, zero overflow, `>=44px` swatch/stepper targets.

## 5. Step-by-Step Build Sequence
1. Classify request as `ecommerce-store`.
2. Write `design-tokens.css` locking warm neutral tokens, hairline/grain surface, and `@import` Display + Body + Mono fonts.
3. Read `adapted/` + `README.md` for >= 5 required components.
4. Wire live category filtering, swatch selection, cart drawer add/remove/quantity math, and toast feedback.
5. Emit `design-use-manifest.json` with `roadmap: "ecommerce-store"`, `fonts`, and verified component paths.
