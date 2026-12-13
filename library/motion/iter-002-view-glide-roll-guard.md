# `iter-002` — View-Timeline Glide & Reduced-Motion-Guarded Kinetic Roll

Scroll-driven `view()` translation (`transform` + `opacity` only, `animation-range: entry 15% exit 70%`) paired with `prefers-reduced-motion: no-preference` guards around all kinetic CSS transforms.

```css
@media (prefers-reduced-motion: no-preference) {
  .curtain-btn::before { transition: transform 240ms cubic-bezier(.22, 1, .36, 1); }
}
```
