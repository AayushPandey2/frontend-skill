# Roadmap: SaaS Landing (`saas-landing`)

- **Slug:** `saas-landing`
- **Minimum Integrated Components (`min_components`):** `5`
- **Required Families:** `navigation-primitives`, `buttons`, `cards`, `tabs-segments`, `forms`
- **Recommended Supporting Families:** `toasts-alerts`, `badges-chips`

## 1. Visual Direction & Atmosphere
- **Canvas & Surface:** Tinted neutral paper or obsidian ground (`#F4F7FB` or `#0D1117` — never raw `#FFFFFF` or `#000000`). Layer a subtle CSS texture from `references/visual/backgrounds/` (`dot-matrix`, `fine-grid`, `radial-halo`) plus hairline `1px` borders separating planes.
- **Depth & Restraint:** Avoid heavy drop shadows on every block and ban neon purple/indigo radial blobs floating behind centered text. Use specular top highlights (`inset 0 1px 0 rgba(255,255,255,0.16)`) and crisp tonal steps.

## 2. Mandatory Component Quota
Pull and adapt at least **5 components** from `references/components/`:
1. `navigation-primitives` (sticky or hairline top bar / responsive drawer)
2. `buttons` (tactile primary CTA + secondary/split action — never plain hover-darken boxes)
3. `tabs-segments` (interactive workflow/architecture mode switcher)
4. `cards` (feature bento or metric proof card without icon-in-tinted-box slop)
5. `forms` + `inputs` + `toasts-alerts` (live interactive waitlist/trial signup or ROI estimator with validation & live-region confirmation)

## 3. Typography Pairing Mandate
Must load and apply explicit non-default webfonts via `<link>` or `@import`:
- **Option A (Product-Led Sans):** Display `Bricolage Grotesque` + Body `Plus Jakarta Sans` + Mono `JetBrains Mono`
- **Option B (Editorial SaaS):** Display `Instrument Serif` + Body `Plus Jakarta Sans` + Mono `IBM Plex Mono`
- **Scale & Tuning:** Hero `h1` at `clamp(2.4rem, 5.2vw, 4.4rem)`, `line-height: 0.96–1.05`, `letter-spacing: -0.03em`; body `1rem`, `line-height: 1.55–1.65`; `font-variant-numeric: tabular-nums` on all metrics/pricing. Default `Inter`/`Roboto`/`Arial`/`system-ui` alone is an automatic rejection.

## 4. Layout Rhythm & Anti-Sameness Rules
- **Ban Cookie-Cutter Stack:** Never use `[Centered Badge -> 2-line Gradient Headline -> 2 Pills -> Grayscale Logos -> 3 Icon-Box Cards -> 3-Tier Pricing]`. Use an asymmetric split hero (`7fr 5fr` or `5fr 7fr`) with an interactive widget/preview above the fold.
- **Breakpoints (`360px`, `768px`, `1280px`, `1440px`):** Single-column flow with `>=44px` tap targets at `360px`, zero horizontal overflow, `@media (prefers-reduced-motion: reduce)` killing all animations.

## 5. Step-by-Step Build Sequence
1. Classify request as `saas-landing`.
2. Write `design-tokens.css` locking palette tokens, background pattern CSS, and `@import` Display + Body + Mono fonts.
3. Open `references/manifest.json` -> read `adapted/` + `README.md` of >= 5 components across the required families.
4. Build layout with real interactive tabs, validated signup/demo form, and tactile CTAs.
5. Emit `design-use-manifest.json` listing `roadmap: "saas-landing"`, loaded `fonts`, and all component source paths.
