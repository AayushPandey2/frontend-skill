# `iter-002` — Downward-Safe Architectural Optical Crop Shift

Calibrates `transform-origin: 50% 72%` with downward vertical pan (`translateY(+3%)`) when zooming into structural piers/lanterns so dark roof geometry never slides upward behind pale-sky serif headlines.

```css
.hero-photo {
  transform-origin: 50% 72%;
  transform: scale(var(--lens-scale, 1)) translate(var(--lens-x, 0%), var(--lens-y, 0%));
}
```
