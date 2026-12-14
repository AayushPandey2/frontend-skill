# Roadmap: Developer Docs (`developer-docs`)

- **Slug:** `developer-docs`
- **Minimum Integrated Components (`min_components`):** `5`
- **Required Families:** `navigation-primitives`, `inputs`, `tabs-segments`, `accordions`, `buttons`, `toasts-alerts`

## 1. Visual Direction & Atmosphere
- **Canvas & Surface:** High-clarity technical canvas (`#F7F8FA` light ink or `#0E1116` dark slate) with subtle `dot-matrix` or hairline sidebar division.
- **Readability First:** Prioritize crisp code-block contrast, `1px` hairline borders, `6px` structural radius, and zero decorative visual noise over prose.

## 2. Mandatory Component Quota
Pull and adapt at least **5 components** from `references/components/`:
1. `navigation-primitives` (collapsible/responsive left doc tree + sticky page outline)
2. `inputs` (instant search/command filter filtering endpoints/sections live)
3. `tabs-segments` (language/package-manager switcher: `cURL` / `TypeScript` / `Python`)
4. `accordions` (expandable API parameter / error-code schemas)
5. `buttons` + `toasts-alerts` (copy-code button with live `"Copied"` toast confirmation + interactive request runner)

## 3. Typography Pairing Mandate
Must load and apply explicit non-default webfonts via `<link>` or `@import`:
- **Option A (Modern Technical):** Display `Outfit` + Body `Plus Jakarta Sans` + Mono `JetBrains Mono`
- **Option B (Editorial Reference):** Display `Newsreader` + Body `DM Sans` + Mono `IBM Plex Mono`
- **Scale & Tuning:** Doc `h1` `clamp(2rem, 3.8vw, 3rem)`, `letter-spacing: -0.03em`; prose capped at `68ch` (`line-height: 1.65`); code & HTTP badges in `JetBrains Mono` / `IBM Plex Mono` with `tabular-nums`.

## 4. Layout Rhythm & Anti-Sameness Rules
- **Pacing:** Sticky search/nav bar -> 2-or-3-column doc layout (sidebar nav + prose column + sticky code/try-it rail on `1280px+`) -> live tabbed SDK examples + expandable parameter reference.
- **Breakpoints (`360px`, `768px`, `1280px`, `1440px`):** Drawer/collapsible nav at `360px`/`768px`, horizontal code scrolling contained cleanly without widening page viewport (`0` overflow).

## 5. Step-by-Step Build Sequence
1. Classify request as `developer-docs`.
2. Write `design-tokens.css` locking high-contrast doc tokens and `@import` Display + Body + Mono fonts.
3. Read `adapted/` + `README.md` for >= 5 required components.
4. Wire live search filtering, synchronized language tabs, copy-to-clipboard toast, and expandable schemas.
5. Emit `design-use-manifest.json` with `roadmap: "developer-docs"`, `fonts`, and verified component paths.
