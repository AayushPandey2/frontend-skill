# `iter-002` — Concentric (`14px`/`6px`/`8px`) Daylight & Nocturne Lume Dial Lens

Interactive horology chronometer dial with pointer-draggable split `clip-path`, synchronized range slider (`min="20" max="80"`), `<clipPath>`-bounded radial-shaded lunar aperture, and dynamic spring/neap harmonic tide wave amplitude.

```css
.dial-lume {
  clip-path: inset(0 calc(100% - var(--split, 42%)) 0 0);
}
```

```js
dialFrame.style.setProperty('--split', `${splitPct}%`);
```
