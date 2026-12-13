# `iter-001` — CSS Scroll-Driven Progress Rail + Telemetry Marquee (MWG Pattern)

Uses Modern Web Guidance CSS `animation-timeline: scroll()` declared after the `animation` shorthand inside `@supports` + `@media (prefers-reduced-motion: no-preference)` with a passive scroll fallback for unsupported browsers.

```css
@media (prefers-reduced-motion: no-preference) {
  @supports (animation-timeline: scroll()) {
    @keyframes grow-progress { from { transform: scaleX(0); } to { transform: scaleX(1); } }
    .scroll-rail {
      animation: grow-progress auto linear;
      animation-timeline: scroll();
    }
  }
}
```
