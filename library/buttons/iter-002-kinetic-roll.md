# Kinetic Vertical Text-Roll Swap Button (`iter-002`)

- **Domain**: Editorial monograph (`Tidal Almanac`)
- **Mechanics**: Stacked two-line `.roll-track` centered inside an overflow-clipped `1.15em` viewport, sliding `-50%` on hover/focus via cubic-bezier editorial easing (disabled when `prefers-reduced-motion: reduce`).

```css
.roll-viewport { display: block; height: 1.15em; overflow: hidden; }
.roll-track { display: flex; flex-direction: column; align-items: center; }
.roll-track span { height: 1.15em; line-height: 1.15em; text-align: center; white-space: nowrap; }
@media (prefers-reduced-motion: no-preference) {
  .roll-track { transition: transform 320ms cubic-bezier(.22, 1, .36, 1); }
  .roll-btn:hover .roll-track, .roll-btn:focus-visible .roll-track { transform: translateY(-50%); }
}
```
