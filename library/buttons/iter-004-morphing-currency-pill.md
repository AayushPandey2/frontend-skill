# Morphing Segmented Currency Control (`iter-004`)

- **Domain**: Fintech operations (`Meridian Treasury`)
- **Mechanics**: Unified 6px architectural radius with GPU-only `transform: translateX(calc(var(--idx, 0) * 100%))` active thumb and tactile press depth on batch action buttons.

```css
.ccy-thumb { width: calc((100% - 6px) / 4); border-radius: 4px; transform: translateX(calc(var(--idx, 0) * 100%)); }
@media (prefers-reduced-motion: no-preference) {
  .ccy-thumb { transition: transform 220ms cubic-bezier(.22, 1, .36, 1); }
}
```
