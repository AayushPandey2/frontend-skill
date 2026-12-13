# `iter-002` — Radial-Masked Dot Matrix + Directional Brass Wash + Paper Grain

Warm coastal alabaster atmosphere (`#F5F2EA`) combining an inline SVG `feTurbulence` paper grain overlay (`0.04` opacity), a `24px` radial-masked dot-matrix (`z-index: 0`), and a gentle directional sunlight wash.

```css
.bg-dots, .bg-lightwash {
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
}
.bg-dots {
  background-image: radial-gradient(circle, rgba(23, 22, 20, 0.22) 1px, transparent 1px);
  background-size: 24px 24px;
  mask-image: radial-gradient(ellipse 78% 66% at 64% 32%, #000 32%, transparent 100%);
}
```
