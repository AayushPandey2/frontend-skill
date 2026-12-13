# Micro-Spring Segmented Filter Indicator (`iter-003`)

- **Mechanics**: GPU-only `transform: translateX(calc(var(--seg, 0) * 100%))` sliding active pill behind segmented filter buttons, wrapped in `@media (prefers-reduced-motion: no-preference)`.

```css
.seg-indicator { transform: translateX(calc(var(--seg, 0) * 100%)); }
@media (prefers-reduced-motion: no-preference) {
  .seg-indicator { transition: transform 220ms cubic-bezier(.22, 1, .36, 1); }
}
```
