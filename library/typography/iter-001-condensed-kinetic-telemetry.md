# `iter-001` — Condensed Display + Tabular Telemetry + Split-Line Mask Reveal

Expressive condensed grotesque (`DIN Alternate` / `Bahnschrift` / `Avenir Next Condensed`) at `-0.04em` tracking paired with `ui-monospace` `tabular-nums` and masked split-line hero reveal (`[data-kinetic-type]`).

```css
h1 {
  font: 700 clamp(2.05rem, 3.4vw, 3.35rem)/1.02 var(--display);
  letter-spacing: -0.04em;
  max-width: 15ch;
}
.mask-line { display: block; overflow: hidden; }
@media (prefers-reduced-motion: no-preference) {
  .mask-inner { animation: line-rise 520ms cubic-bezier(.22, 1, .36, 1) both; }
}
```
