# High-Contrast Editorial Serif + Swiss Asymmetric Grid (`iter-002`)

- **Domain**: Editorial monograph (`Tidal Almanac`)
- **Mechanics**: Tight negative display tracking (`-0.03em`) with italic ochre emphasis paired with a `17rem` sticky index rail and `56ch` prose measure.

```css
h1 { font: 400 clamp(2.5rem, 4.6vw, 4.25rem)/.98 var(--serif); letter-spacing: -.03em; max-width: 12ch; }
.chapters { display: grid; grid-template-columns: minmax(0, 17rem) minmax(0, 1fr); gap: clamp(1.5rem, 4vw, 3.5rem); }
.rail { position: sticky; top: 1.5rem; border-top: 2px solid var(--ink); padding-top: 1rem; }
```
