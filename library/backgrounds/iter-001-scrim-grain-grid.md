# `iter-001` — Directional Dark Concrete Scrim + `feTurbulence` Grain + Drafting Hairline Grid

Directional gradient scrim over architectural studio photography paired with subtle `0.032` `feTurbulence` surface noise and `48px` below-fold hairline grid.

```css
.poster-scrim {
  position: absolute;
  inset: 0;
  z-index: 1;
  background:
    linear-gradient(180deg, rgba(11, 13, 16, 0.84) 0%, rgba(11, 13, 16, 0.34) 44%, rgba(11, 13, 16, 0.72) 100%),
    linear-gradient(90deg, rgba(11, 13, 16, 0.68) 0%, rgba(11, 13, 16, 0.14) 62%, transparent 100%);
}
```
