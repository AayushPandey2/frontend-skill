# `iter-005` — Wide Architectural Display + Hairline Mono

Domain fit: **Architecture Studio (`Kuroda & Holm`)**

## System Token Stack
- `--display`: `'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif` (or crisp architectural grotesque fallback) with `-0.03em` display tracking
- `--mono`: `ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace` with `tabular-nums` for span, RT60, density, and absorption values
- Hero `h1` clamp sized (`clamp(2.05rem, 3.2vw, 3rem)`, `max-width: 17ch`) to fit `<= 3` lines across `1440px` and `390px` while maintaining `h1 / body >= 2.0`

```css
h1 {
  margin: 0;
  font: 700 clamp(2.05rem, 3.2vw, 3rem)/1.03 var(--display);
  letter-spacing: -.03em;
  max-width: 17ch;
}
.ledger-table {
  font: 500 .84rem/1.35 var(--mono);
  font-variant-numeric: tabular-nums;
}
```
