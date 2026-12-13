# `iter-001` — Photographic `clip-path` View Wipe + Scroll-Driven Rail (MWG)

Smooth GPU-composited `clip-path: inset(...)` transition switching between front wind-tunnel photography (`assets/hero.jpg`) and rear track-pack diffuser study (`assets/detail.jpg`), paired with `animation-timeline: scroll()` rail.

```css
.photo-detail { clip-path: inset(0 0 0 100%); }
.photo-stack[data-view="detail"] .photo-detail { clip-path: inset(0 0 0 0); }
@media (prefers-reduced-motion: no-preference) {
  .photo-detail { transition: clip-path 560ms cubic-bezier(.22, 1, .36, 1); }
}
```
