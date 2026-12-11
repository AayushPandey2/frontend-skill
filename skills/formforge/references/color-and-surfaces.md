# Color, Contrast & Surface Intelligence

**Load when**: Creating a palette, extending theme tokens, building dark mode, or designing elevation/surfaces.

## 1. Semantic Color System & Palette Workflow

Map colors by functional role rather than raw hex names (`canvas`, `surface`, `elevated-surface`, `border`, `text-primary`/`secondary`/`muted`, `action-primary`/`secondary`, `accent`, `focus-ring`, `selection`, `success`/`warning`/`error`/`info`, `disabled`, `dataviz`). Reuse existing tokens; skip 10-step scales for single-use colors.

**Palette steps**: 1. Product tone -> 2. Dominant neutral base -> 3. 1–2 intentional accents (no arbitrary color bans) -> 4. Semantic roles & interactive states -> 5. Contrast check (see [accessibility-engineering.md](accessibility-engineering.md)) -> 6. Prune unused colors. Never communicate status or chart series by color alone.

Record each role with the surface it touches, including focus outside a control and chart marks against the plot. For a concrete design gap, use the [Atlas color entries](../atlas/color/INDEX.md) to check theme pairings or choose a chart emphasis that preserves directly labeled data under monochrome and forced colors.

## 2. Light & Dark Modes

Build dark mode only when requested or standard for the repo. **Never invert blindly**: step dark surfaces by elevation (higher = slightly lighter), reduce glare, soften harsh borders, desaturate bright accents slightly, and tune media/shadow contrast while preserving brand identity.

## 3. Materiality, Elevation & Surfaces

Apply flat surfaces, borders, shadows, overlays, blur, gradients, textures, and corner radii under one coherent rationale:
- **Borders** for crisp separation; **shadows/elevation** for overlays/popovers; **blur/transparency** sparingly for layered chrome; **textures/gradients** only when reinforcing material character.
- **Review contextually**: combined shadows, borders, blur and gradients should serve the direction; check nested radii and measure costly filters rather than banning expressive combinations.

## 4. OKLCH & Relative Color Syntax

- Use OKLCH lightness `L` to order surfaces and make a foreground lighter or darker as needed. Check the rendered, composited pairs with WCAG 2.2 contrast. Require 4.5:1 for ordinary text, 3:1 for large text, and 3:1 for essential control boundaries, graphical information and focus cues against adjacent colors. A fixed OKLCH lightness difference gives no reliable contrast ratio.
- Declare an sRGB fallback before a state derived with `oklch(from var(--token) calc(l + 0.1) c h)`. When assigning a custom property, put the relative override inside `@supports (color: oklch(from red l c h))` so unsupported syntax keeps the fallback.
- Convert tokens into each target gamut before shipping. Reduce chroma at fixed lightness and hue until the sRGB fallback is in gamut, then gate wider colors with `@media (color-gamut: p3)`. Check the actual sRGB and P3 pairs, gradient extrema and transparency over the darkest and lightest expected surfaces. [Evil Martians’ OKLCH notes](../observatory/sources/computational-data/oklch-relative-color.md)
