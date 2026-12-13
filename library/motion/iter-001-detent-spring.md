# Snappy Mechanical Detent Spring (`iter-001`)

- **Mechanics**: CSS `linear()` spring curve for tactile hardware controls, strictly gated inside `@media (prefers-reduced-motion: no-preference)`.

```css
:root { --spring: linear(0, .46 18%, 1.07 49%, .98 76%, 1); }
@media (prefers-reduced-motion: no-preference) {
  .keycap { transition: transform 180ms var(--spring), box-shadow 180ms ease; }
  .dial-pointer { transition: transform 160ms var(--spring); }
}
```
