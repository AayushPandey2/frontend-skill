# `iter-001` — Archetype A: Full-Bleed Photographic Poster

Domain fit: **Automotive Track Coupe (`Vektor RS-9`)**

- Edge-to-edge full-bleed `100svh` photographic container (`grid-template-columns: minmax(0, 1fr)` on desktop; unclipped unobstructed media frame above controls on `<= 560px` mobile)
- Top viewport HUD hairline bar + giant display poster title + open photographic core + bottom CTA/variant controls + 4-cell hairline telemetry rail

```css
.poster-hero {
  position: relative;
  min-height: 100svh;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto 1fr auto auto;
}
```
