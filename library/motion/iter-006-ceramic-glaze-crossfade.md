# `iter-006` — Organic Spring Press + SVG Glaze Crossfade

Tactile spring press feedback and GPU-friendly SVG glaze fill transitions gated cleanly behind `@media (prefers-reduced-motion: no-preference)`.

```css
@media (prefers-reduced-motion: no-preference) {
  .crate-btn { transition: transform 180ms cubic-bezier(.22, 1, .36, 1), background-color 180ms ease; }
  .crate-btn:active { transform: translateY(2px); box-shadow: 0 1px 0 var(--soot); }
  .vessel-svg path, .vessel-svg ellipse { transition: fill 240ms ease, stroke 240ms ease; }
}
```
