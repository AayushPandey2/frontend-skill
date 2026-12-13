# `iter-001` — Masked Drafting Grid + Directional Wash + Telemetry Canvas + `feTurbulence` Grain

Layered dark-surface atmosphere (important: keep fixed backdrop layers at `z-index: 0` with page regions at `z-index: 2` so `body { background-color }` never occludes them while still providing a non-pure computed body background).

```css
.bg-grid, .bg-wash, #telemetry-canvas {
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
}
main, .footer { position: relative; z-index: 2; }
.bg-grid {
  background-image:
    linear-gradient(to right, rgba(236, 234, 226, 0.085) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(236, 234, 226, 0.085) 1px, transparent 1px);
  background-size: 36px 36px;
  mask-image: radial-gradient(ellipse 82% 68% at 62% 28%, #000 38%, transparent 100%);
}
```
