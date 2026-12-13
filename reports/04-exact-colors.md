# Report 04 — Exact Colors & WCAG Contrast Matrix

Sample Entry: [`quiet-monochrome.json`](../references/visual/palettes/quiet-monochrome.json) · Validator check: [`scripts/validate-catalog.py`](../scripts/validate-catalog.py)

## Observed Upstream Tokens vs. Adapted Semantic Tokens
- **Directly observed upstream Uiverse tokens**: `https://uiverse.io/namecho/quiet-panther-93` declares `#cccccc` and `#4296f4` (tracked separately under `observed_upstream_reference_tokens` in every palette JSON without polluting production tokens).
- **Adapted semantic tokens**: All 10 palettes declare complete semantic tokens (`bg`, `surface`, `raised`, `text`, `muted`, `accent`, `accent_on`, `border`, `focus`, `success`, `warning`, `error`, `info`), programmatically checked so every text/surface/accent pairing exceeds `4.5:1`.

| Palette ID | Theme | `--ff-bg` | `--ff-surface` | `--ff-text` | `--ff-accent` | Min Verified Text Contrast Ratio | Applied In |
| --- | --- | --- | --- | --- | --- | ---: | --- |
| `pal-quiet-monochrome` | light | `#F8F8F6` | `#FFFFFF` | `#1A1A1A` | `#303030` | 6.39:1 | `T5-dev-docs`, `H1-booking-workbench` |
| `pal-technical-blue` | light | `#F4F7FB` | `#FFFFFF` | `#142033` | `#1D4ED8` | 6.46:1 | `T1-saas-landing` |
| `pal-dark-graphite` | dark | `#101114` | `#1A1D22` | `#F3F4F6` | `#93B4FF` | 7.98:1 | `T2-ops-dashboard` |
| `pal-warm-editorial` | light | `#F6F0E7` | `#FFF9F1` | `#2C221D` | `#9B3F25` | 6.13:1 | `T4-editorial-portfolio` |
| `pal-botanical` | light | `#F3F6F0` | `#FFFFFF` | `#1E3126` | `#235D3A` | 6.43:1 | `T3-commerce-catalog` |
| `pal-deep-violet` | dark | `#171322` | `#231E35` | `#F5F2FC` | `#C2AEFF` | 7.30:1 | Studio dark preset |
| `pal-ocean` | light | `#EFF6F7` | `#FFFFFF` | `#16333C` | `#00647A` | 6.18:1 | `T6-mobile-onboarding` |
| `pal-industrial` | light | `#F2F1ED` | `#FFFFFF` | `#242420` | `#9C4115` | 6.08:1 | Industrial preset |
| `pal-rose-editorial` | light | `#FBF2F2` | `#FFF9F9` | `#3B2329` | `#992B4B` | 6.23:1 | Monograph preset |
| `pal-ink-and-paper` | light | `#FFFCF5` | `#FFFFFF` | `#212126` | `#4433A6` | 7.01:1 | Print preset |
