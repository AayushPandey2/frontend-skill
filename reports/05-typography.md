# Report 05 — Typography Systems Registry

Sample Entry: [`humanist-sans.json`](../references/visual/typography/humanist-sans.json) · Manifest: [`manifest.json`](../references/manifest.json)

## Complete Type Systems (10 / 10 Accepted)

Every recipe defines separate `--ff-disp` (heading), `--ff-body` (prose/controls), and `--ff-mono` (HUD/tabular numbers) stacks, fluid `clamp()` H1 sizing, explicit line-height, tracking, `max_measure` (`ch`), and `font-variant-numeric: tabular-nums`. Zero unlicensed webfont binaries are bundled (`font_license`: OS-native fallback stacks only).

| Type System ID | Display Role Stack | Body Role Stack | Fluid H1 Scale | H1 Leading / Tracking | Applied In |
| --- | --- | --- | --- | --- | --- |
| `type-humanist-sans` | `system-ui, -apple-system, 'Segoe UI', sans-serif` | `system-ui, sans-serif` | `clamp(2rem, 4.2vw, 3.3rem)` | `1.05` / `-0.025em` | `H1-booking-workbench` |
| `type-neo-grotesk` | `'Helvetica Neue', Arial, system-ui, sans-serif` | `'Helvetica Neue', system-ui, sans-serif` | `clamp(1.9rem, 4vw, 3.1rem)` | `1.02` / `-0.03em` | `T1-saas-landing`, `T2-ops-dashboard` |
| `type-geometric-sans` | `Avenir, 'Century Gothic', system-ui, sans-serif` | `system-ui, sans-serif` | `clamp(2rem, 4.5vw, 3.4rem)` | `1.04` / `-0.02em` | `T3-commerce-catalog` |
| `type-editorial-serif-sans` | `Iowan Old Style, Georgia, 'Times New Roman', serif` | `system-ui, -apple-system, sans-serif` | `clamp(2.35rem, 5.2vw, 4.1rem)` | `0.96` / `-0.03em` | `T4-editorial-portfolio` |
| `type-display-serif-text-serif` | `Palatino, 'Book Antiqua', Georgia, serif` | `Georgia, serif` | `clamp(2.4rem, 5vw, 4rem)` | `0.98` / `-0.025em` | Long-form literary presets |
| `type-monospace-accent-sans` | `system-ui, -apple-system, sans-serif` | `system-ui, -apple-system, sans-serif` | `clamp(1.95rem, 4.2vw, 3.25rem)` | `1.04` / `-0.025em` | `T5-dev-docs` |
| `type-condensed-display-neutral` | `'Arial Narrow', 'Roboto Condensed', Impact, sans-serif` | `system-ui, sans-serif` | `clamp(2.6rem, 6vw, 4.6rem)` | `0.94` / `-0.02em` | Expressive poster presets |
| `type-rounded-sans` | `ui-rounded, 'Hiragino Maru Gothic ProN', system-ui, sans-serif` | `system-ui, sans-serif` | `clamp(1.8rem, 3.8vw, 2.8rem)` | `1.08` / `-0.015em` | `T6-mobile-onboarding` |
| `type-slab-sans` | `Rockwell, 'Roboto Slab', Georgia, serif` | `system-ui, sans-serif` | `clamp(2.1rem, 4.5vw, 3.5rem)` | `1.02` / `-0.02em` | Hardware spec sheets |
| `type-system-native` | `system-ui, -apple-system, BlinkMacSystemFont, sans-serif` | `system-ui, sans-serif` | `clamp(1.85rem, 4vw, 3rem)` | `1.06` / `-0.02em` | Minimal utility apps |
