# Tactile Ledger Button & Segmented Motion (`iter-004`)

- **Mechanics**: Crisp micro-elevation (`140ms` ease) on hover/active and sliding segmented thumb inside `@media (prefers-reduced-motion: no-preference)`.

```css
@media (prefers-reduced-motion: no-preference) {
  .btn-primary, .btn-secondary { transition: transform 140ms ease, box-shadow 140ms ease; }
  .btn-primary:hover:not(:disabled) { transform: translateY(-1px); }
}
```
