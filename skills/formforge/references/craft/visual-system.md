# Craft: Visual System

Unified rules for art direction, OKLCH/DTCG tokens, contrast, typography, backgrounds, focal-point cropping, responsive media, and theme synthesis.

## Art Direction, Dimensions & Divergence

- Define one clear Brand Spine (visual thesis, motif, typography, color, geometry) and 8 composable design dimensions (`density`, `editorialCharacter`, `immersion`, `expressiveness`, `operationalEfficiency`, `geometryRegime`, `mediaProminence`, `motionIntensity`) via `ff direction compose`.
- Vary structural hierarchy, layout grammar, and focal mechanisms across briefs; verify non-color divergence (`>= 0.35`) with `ff direction diverge` so concepts are never shallow palette swaps (`SHALLOW_COLOR_CLONE`).
- Record explicit brand pins and unknowns; never invent client facts, metrics, locations, or testimonials.

## Color, OKLCH & Token Architecture

- Generate three-layer tokens (primitive -> semantic -> component) in W3C DTCG (`2025.10`), CSS custom properties, and Tailwind v4 `@theme` via `ff tokens generate --seed <hex>` (use `--preserve-brand` when brand colors are pinned).
- Verify normative **WCAG 2.2** contrast (`>= 4.5:1` normal text, `>= 3:1` large text and UI boundaries) via `ff tokens verify`; treat **APCA** (`0.0.98G-4g`) strictly as advisory telemetry, never a normative gate.
- Use neutral surface steps for structure; check `<project>/.formforge/history.json` hue-collision advisories (`< 15 deg`) across sessions.

## Background & Wallpaper Classes

Classify every hero or canvas background explicitly before sourcing imagery; **no wallpaper** (`architectural-solid`) is often the strongest choice for operational, financial, documentation, or high-density reading surfaces.

- **Class A (`photographic-editorial`)**: Real photography with subject depth, natural lighting, and clear negative space for overlays (e.g., hospitality, luxury commerce, architecture, photography portfolios). Verify per-asset license and attribution (`wikimedia-commons`, `nasa-images`, user-owned, or authenticated `unsplash-api`/`pexels-api`).
- **Class B (`procedural-textured`)**: Subtle paper grain, architectural grid, tactile surface noise, or SVG/CSS pattern where texture supports materiality without competing with foreground content (e.g., editorial magazines, craft brands, educational platforms).
- **Class C (`light-field-atmospheric`)**: Soft multi-stop OKLCH tonal fields, diffused ambient light, or low-contrast atmospheric gradients with strict banding/legibility restraint (e.g., product launches, interactive storytelling, SaaS hero framing).
- **Class D (`architectural-solid`)**: Clean neutral or tinted solid surfaces separated by hairlines, typographic scale, and elevation steps — **NO wallpaper** (e.g., financial dashboards, developer documentation, dense SaaS workspaces, quiet editorial reading).

## Focal-Point Coordinates & Responsive Crop Planning

- Express focal points as normalized coordinates `x` and `y` in `[0, 1]` (`0,0` top-left, `1,1` bottom-right) paired with an honest provenance `method`: `USER_DECLARED`, `SOURCE_METADATA`, `AGENT_OBSERVED`, `OPTIONAL_PROVIDER_ESTIMATED`, or `UNKNOWN`.
- Plan explicit `cropIntentions` across `desktop` (`16:9` / `21:9`), `tablet` (`4:3` / `3:2`), and `mobile` (`4:5` / `9:16`).
- **Avoid blind percentage-to-CSS conversion**: `object-position: <x%> <y%>` aligns the point `(x, y)` of the image to `(x, y)` of the container, which can still clip faces, products, or typography safe zones under extreme aspect-ratio deltas. Specify art-directed `<picture>` crops or container aspect ratios when desktop and mobile aspect ratios diverge significantly.

## Advisory Palette Compatibility

- Reuse Formforge's alpha.3 OKLCH math (`scripts/lib/tokens/oklch.mjs`) to evaluate hue distance, lightness separation, and chroma harmony between sampled or declared background colors and semantic foreground tokens.
- Record `paletteCompatibility` with `status: "ADVISORY"`, `surfacePolarity` (`LIGHT`, `DARK`, `MIXED`, or `UNKNOWN`), concrete `observations`, and `requiresVisualReview: true`. Never treat automated palette math as a substitute for inspecting real text legibility over photography or gradients (scrims, local luminance shifts, and edges require visual review).

## Bundled Fonts, Role Flexibility & Loading Strategy

- Verified offline font bundle lives in `skills/formforge/assets/fonts/` with `inventory.json` and `assets/licenses/SIL-OFL-1.1.txt` (total `.woff2` budget strictly `<= 400,000` bytes / 400 KB decimal; **ZERO Fontshare assets** bundled or redistributed).
- Current bundled kit covers three complementary roles: **Inter** (`ui-sans`, 400/600), **Fraunces** (`display-editorial-serif`, 400/600), and **JetBrains Mono** (`technical-mono`, 400), all latin-subset `OFL-1.1` WOFF2.
- Choose typography architecture to fit the brief rather than forcing a fixed 2-font rule:
  - **1-role**: Single disciplined sans or serif across hierarchy via size/weight/tracking.
  - **2-role**: Expressive display/editorial paired with neutral UI/body sans.
  - **3-role**: Display + UI sans + technical monospace for code, data, or tabular telemetry.
  - **System-native**: Zero-download system UI stack (`system-ui`, `ui-monospace`) for ultra-fast operational tools.
  - **Variable**: Single variable WOFF2 when multiple weights/optical sizes are needed and verified within budget.
- Load self-hosted WOFF2 with `font-display: swap`, explicit `unicode-range` subsets, `<link rel="preload" as="font" type="font/woff2" crossorigin>` only for above-the-fold primary faces, and metric-matched local fallback stacks. Keep body measure `<= 80ch` and prevent mid-word breaks.

## Responsive Image Planning

- Reserve intrinsic `width` and `height` (or `aspect-ratio`) on every media slot to prevent layout shift, and supply meaningful `alt` text (empty `alt=""` only for purely decorative backgrounds).
- Emit responsive `srcset` width descriptors and accurate `sizes` attributes; use `<picture>` with `<source media="...">` for art-direction crops and AVIF/WebP format fallbacks.
- Prefer framework-native media pipelines when present (`next/image` in Next.js, `astro:assets` in Astro, `vite-imagetools` in Vite, or explicit `<picture>` + `srcset`/`sizes` in plain HTML), and record planned vs. generated vs. verified variants in `visual-manifest.json`.

## Non-Template Theme Synthesis & Visual Coherence

- Synthesize themes directly from the domain, Brand Spine, 8 design dimensions, surface polarity, typography roles, and background class — **never** select from cliché preset labels (`dark-modern`, `premium-purple`, `cyber-neon`, `clean-minimal`) and **never** emit a deterministic numeric "beauty score".
- Coherence checklist before handoff:
  1. Background class serves task legibility (no gratuitous wallpaper on dense operational or reading views).
  2. Focal-point and safe-zone crops hold across desktop, tablet, and mobile viewports (verify via `--contact-sheet` + full-res inspection).
  3. Text overlays and scrims pass normative WCAG 2.2 contrast and visual review.
  4. Font licenses, subsets, fallback metrics, and bundle budgets are verified.
  5. Every section has a distinct task purpose with active, domain-authentic copy and verb-object controls ("Save changes", not "Submit").
