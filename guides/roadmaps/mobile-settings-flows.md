# Roadmap: Mobile & Settings Flows (`mobile-settings-flows`)

- **Slug:** `mobile-settings-flows`
- **Minimum Integrated Components (`min_components`):** `5`
- **Required Families:** `forms`, `inputs`, `switches`, `buttons`, `toasts-alerts`
- **Recommended Supporting Families:** `sliders-steppers`, `radio-buttons`, `checkboxes`

## 1. Visual Direction & Atmosphere
- **Canvas & Surface:** Tactile focused ground (`dot-matrix` or `layered-mesh` tinted neutral `#F4F7FB` / `#101114`) with a centered or balanced split task card (`8px–10px` radius, hairline borders, `20px–24px` comfortable padding).
- **Focus Craft:** Clear step progression, inline feedback, and unambiguous primary vs. destructive actions.

## 2. Mandatory Component Quota
Pull and adapt at least **5 components** from `references/components/`:
1. `forms` (multi-step wizard or structured settings flow retaining state across Back/Next)
2. `inputs` (floating-label or masked OTP/formatted input with inline validation + `aria-describedby`)
3. `switches` or `checkboxes` / `radio-buttons` (accessible preference toggles or plan choices)
4. `buttons` (tactile loading/busy CTA with double-submit lock + clear Back/Discard actions)
5. `toasts-alerts` (inline error banner with Retry recovery + dismissible success/undo live-region toast)

## 3. Typography Pairing Mandate
Must load and apply explicit non-default webfonts via `<link>` or `@import`:
- **Option A (Crisp Flow):** Display `Outfit` + Body `Plus Jakarta Sans` + Mono `JetBrains Mono`
- **Option B (Warm Utility):** Display `Fraunces` or `Bricolage Grotesque` + Body `DM Sans` + Mono `IBM Plex Mono`
- **Scale & Tuning:** Heading `clamp(1.75rem, 3.6vw, 2.75rem)`, `letter-spacing: -0.025em`; mono `12px` step counters (`STEP 1 OF 3`) in `tabular-nums`; input font `>=16px` (`1rem`) on mobile to prevent iOS zoom.

## 4. Layout Rhythm & Anti-Sameness Rules
- **Pacing:** Compact split context (`desktop`) / clean single stack (`mobile`) -> visual segmented progress bar -> focused single-concern steps -> `<dl>` review ledger -> resilient launch/save with explicit error/retry + success toast.
- **Breakpoints (`360px`, `768px`, `1280px`, `1440px`):** Zero 2-line label clipping at `360px`, every tap target `>=44px`, focus restored when steps advance, go back, or toasts dismiss.

## 5. Step-by-Step Build Sequence
1. Classify request as `mobile-settings-flows`.
2. Write `design-tokens.css` locking palette, subtle texture, and `@import` Display + Body + Mono fonts.
3. Read `adapted/` + `README.md` for >= 5 required components.
4. Wire full multi-step or settings state, error recovery, keyboard focus handoff, and reduced-motion rules.
5. Emit `design-use-manifest.json` with `roadmap: "mobile-settings-flows"`, `fonts`, and verified component paths.
