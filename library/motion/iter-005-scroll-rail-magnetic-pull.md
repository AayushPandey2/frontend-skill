# `iter-005` — Scroll Rail + Magnetic Pull Preset

GPU-composited reading rail driven by passive scroll listener (`transform: scaleX(...)`) paired with zero running animations under `prefers-reduced-motion: reduce`.

```css
.scroll-rail {
  position: fixed;
  top: 0; left: 0; right: 0;
  height: 3px;
  background: var(--moss);
  transform-origin: left center;
  transform: scaleX(var(--scroll, 0));
  z-index: 40;
}
@media (prefers-reduced-motion: reduce) {
  .scroll-rail { transition: none; }
}
```
