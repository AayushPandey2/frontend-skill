# Report 06 — Design Directions, Layouts & Section Recipes

Sample Entries: [`product-led.json`](../references/visual/design-directions/product-led.json), [`product-led-split.json`](../references/visual/layouts/product-led-split.json), [`hero.json`](../references/visual/sections/hero.json)

## 1. Layout Configurations (10 / 10 Accepted)

| Layout ID | Desktop Structure | Max Width / Gutter | Mobile Reflow (`<= 820px`) | Verified Zero Overflow (`360–1440px`) | Applied In |
| --- | --- | --- | --- | --- | --- |
| `lay-product-led-split` | `5fr 7fr` 2-col split | `1200px` / `24px` | `1fr` stacked text then tour console | PASS | `T1-saas-landing` |
| `lay-modular-dashboard` | `240px` rail + fluid workspace | `1440px` / `16px` | Top header rail + stacked rows | PASS | `T2-ops-dashboard` |
| `lay-catalog` | `260px` filter rail + 2×2 card grid | `1280px` / `24px` | Single-column filters above product cards | PASS | `T3-commerce-catalog` |
| `lay-editorial-asymmetric` | `4fr 8fr` staggered folio | `1320px` / `28px` | `1fr` preserving heading & monograph order | PASS | `T4-editorial-portfolio` |
| `lay-documentation` | `248px` sticky rail + `72ch` prose | `1360px` / `32px` | `minmax(0, 1fr)` stacked nav & docs | PASS | `T5-dev-docs` |
| `lay-minimal-one-page` | Single centered container (`560–1000px`) | `1000px` / `20px` | Compact `20px` padding, 48px targets | PASS | `T6-mobile-onboarding`, `H1-booking-workbench` |
| `lay-centered-visual-below` | `760px` lead + `1120px` stage | `1120px` / `20px` | Full-width stage | Registry verified | — |
| `lay-bento-feature` | `12-column` `7/5` + `4/4/4` bento | `1240px` / `20px` | `1–2` responsive tracks | Registry verified | — |
| `lay-image-first-immersive` | Full-bleed viewport + inset overlay | `1440px` / `24px` | High-contrast inset card | Registry verified | — |
| `lay-typographic-feature` | Full-width display lead + hairline index | `1320px` / `24px` | Clamped fluid display scale | Registry verified | — |

## 2. Section & Direction Taxonomy
All 10 design directions (`editorial`, `minimal`, `technical`, `expressive`, `product-led`, `immersive`, `commerce`, `documentation`, `dashboard`, `mobile`) and 10 section recipes (`hero`, `navbar`, `social-proof`, `features`, `bento`, `pricing`, `faq`, `cta`, `footer`, `dashboard-shell`) are linked into `references/manifest.json` and retrieved coherently by [`scripts/retrieve-references.py`](../scripts/retrieve-references.py).
