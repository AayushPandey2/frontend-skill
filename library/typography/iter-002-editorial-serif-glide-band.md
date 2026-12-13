# `iter-002` — Editorial Serif + GPU Scroll-Linked Tracking Band

Pairs high-contrast editorial serif (`Iowan Old Style` / `Palatino Linotype` / `Georgia`) at `-0.03em` tracking with `ui-monospace` `tabular-nums`, plus a GPU-composited scroll-linked `view()` band using `transform: translateX(...)` and `opacity` instead of layout-reflowing `letter-spacing`.

```css
@media (prefers-reduced-motion: no-preference) {
  @supports (animation-timeline: view()) {
    @keyframes glide-band {
      from { transform: translateX(-28px); opacity: 0.72; }
      to { transform: translateX(0); opacity: 1; }
    }
    .kinetic-line {
      animation: glide-band linear both;
      animation-timeline: view();
      animation-range: entry 15% exit 70%;
    }
  }
}
```
