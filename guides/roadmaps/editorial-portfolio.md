# Roadmap: Editorial Portfolio (`editorial-portfolio`)

- **Slug:** `editorial-portfolio`
- **Minimum Integrated Components (`min_components`):** `5`
- **Required Families:** `navigation-primitives`, `tabs-segments`, `cards`, `buttons`, `dialogs-drawers`
- **Recommended Supporting Families:** `accordions`, `forms`

## 1. Visual Direction & Atmosphere
- **Canvas & Surface:** High-contrast gallery paper (`#F4F2EC`) or deep studio charcoal (`#141413`) with subtle `monochrome-grain` or `topographic-lines` texture. Separate case studies and index rows with crisp `1px` architectural hairlines (`0px–2px` corners).
- **Ban Decorative Fluff:** Zero neon blobs, zero rounded SaaS pricing cards, zero stock icons in tinted boxes.

## 2. Mandatory Component Quota
Pull and adapt at least **5 components** from `references/components/`:
1. `navigation-primitives` (minimal top index bar with active section indicator)
2. `tabs-segments` (discipline filter: All / Architecture / Systems / Motion)
3. `cards` (numbered case-study rows/panels `01 / 02 / 03` with metadata tags)
4. `buttons` (kinetic arrow/underline or crosshair action buttons)
5. `dialogs-drawers` or `accordions` + `forms` (interactive case-study detail drawer/modal + working commission inquiry form)

## 3. Typography Pairing Mandate
Must load and apply explicit non-default webfonts via `<link>` or `@import`:
- **Option A (Monograph Serif):** Display `Newsreader` or `Cormorant Garamond` + Body `Plus Jakarta Sans` + Mono `IBM Plex Mono`
- **Option B (Swiss Poster):** Display `Syne` + Body `DM Sans` + Mono `JetBrains Mono`
- **Scale & Tuning:** Statement `h1` `clamp(2.8rem, 6.8vw, 5.8rem)`, `line-height: 0.92`, `letter-spacing: -0.04em`; body `1.05rem`, `line-height: 1.62`, max `65ch`; index numbers (`01`, `02`, years) in `tabular-nums`.

## 4. Layout Rhythm & Anti-Sameness Rules
- **Pacing:** Monumental typographic opening + metadata rail -> asymmetric featured case-study split -> numbered interactive archive/index -> expandable dossier or inquiry drawer.
- **Breakpoints (`360px`, `768px`, `1280px`, `1440px`):** Fluid `clamp()` display headline scaling cleanly without horizontal overflow at `360px`, `prefers-reduced-motion` support.

## 5. Step-by-Step Build Sequence
1. Classify request as `editorial-portfolio`.
2. Write `design-tokens.css` locking gallery palette, grain/hairline surface, and `@import` Display + Body + Mono fonts.
3. Read `adapted/` + `README.md` for >= 5 required components.
4. Build interactive discipline filter, case-study detail drawer, and validated inquiry flow.
5. Emit `design-use-manifest.json` with `roadmap: "editorial-portfolio"`, `fonts`, and exact component paths.
