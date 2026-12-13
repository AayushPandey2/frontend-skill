# Report 07 — Motion & Reduced-Motion Choreography

Sample Entry: [`dialog-enter.json`](../references/visual/motion/dialog-enter.json) · Manifest: [`manifest.json`](../references/manifest.json)

## Implemented Motion Primitives (10 / 10 Accepted)

Upstream video motion archives (`screensdesign.com/animation-explorer` and `awwwards.com`) returned placeholder/restricted access during Phase 1 (`UNVERIFIED` upstream timings). All 10 motion primitives below use independently engineered GPU-composited properties (`transform`, `opacity`, `stroke-dashoffset`) with zero layout-thrashing animation (`width`, `height`, `top`, `left`) and zero scroll hijacking. Under `@media (prefers-reduced-motion: reduce)`, Playwright verifies `runningAnimations === 0` across every component preview and benchmark build.

| Motion ID | Trigger | Proposed Timing / Easing | Properties Animated | Static Reduced-Motion Fallback |
| --- | --- | --- | --- | --- |
| `mot-button-press` | `active` | `100ms` `cubic-bezier(0.2, 0, 0, 1)` | `transform` | Instant state change (`transition: none`) |
| `mot-hover-feedback` | `hover` | `160ms` `ease-out` | `transform` | Instant hover surface contrast |
| `mot-checkbox-draw` | `change` | `180ms` `ease-out` | `stroke-dashoffset` (`20 -> 0`) | Immediate checked mark render |
| `mot-toggle-thumb` | `click` | `200ms` `cubic-bezier(0.34, 1.56, 0.64, 1)` | `translateX` (`0 -> 20px`) | Immediate snapped thumb position |
| `mot-tooltip-reveal` | `focus/hover` | `120ms` `ease-out` | `opacity` | Instant show/hide on Esc & click |
| `mot-menu-popover` | `open` | `160ms` `ease-out` | `opacity`, `translateY` | Instant dropdown open |
| `mot-dialog-enter` | `showModal` | `220ms` `cubic-bezier(0.16, 1, 0.3, 1)` | `opacity`, `scale` | Instant top-layer focus transfer |
| `mot-tab-indicator` | `click/arrow` | `180ms` `ease-out` | `transform` | Immediate tabpanel swap |
| `mot-scroll-reveal` | `scroll` | `300ms` `linear` | `transform`, `opacity` | Content 100% visible statically |
| `mot-loading-progress` | `pending` | `750ms` `linear` | `rotate(0 -> 360deg)` | Static text status + manual pause trigger |
