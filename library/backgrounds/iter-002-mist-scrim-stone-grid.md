# `iter-002` — Kyoto Mist Scrim + Architectural Drafting Grid + Verified `feTurbulence` Grain

Dual-polarity architectural scrim paired with `48px` warm stone paper drafting grid (`#F2F1EC`) and matched SVG `id="paperGrain"` turbulence texture.

```html
<svg class="grain-overlay" aria-hidden="true">
  <filter id="paperGrain"><feTurbulence type="fractalNoise" baseFrequency="0.78" numOctaves="3" stitchTiles="stitch"/></filter>
  <rect width="100%" height="100%" filter="url(#paperGrain)"/>
</svg>
```
