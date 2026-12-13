# `iter-006` — Humanist Warm Serif + Tracked Small-Caps

Domain fit: **Artisan E-Commerce (`Kiln & Salt — Wood-Fired Stoneware`)**

## System Token Stack
- `--serif`: `Georgia, 'Liberation Serif', Cambria, serif` for unhurried craft headlines and glaze titles
- `--sans`: `'Optima', 'Segoe UI', 'Helvetica Neue', sans-serif` with tracked uppercase `.small-caps` eyebrows (`0.16em`)
- `--mono`: tabular numerals for temperatures (`\u00A0°C` non-breaking space preventing orphaned unit symbols), crate subtotals, and firing schedules

```css
h1 {
  margin: 0;
  font: 400 clamp(2.02rem, 3.3vw, 3.05rem)/1.06 var(--serif);
  letter-spacing: -.02em;
  max-width: 16ch;
}
.small-caps {
  font: 600 .74rem/1.2 var(--sans);
  letter-spacing: .16em;
  text-transform: uppercase;
}
```
