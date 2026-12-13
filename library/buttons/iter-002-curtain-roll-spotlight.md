# `iter-002` — `::before` Liquid Curtain CTA + Centered Text-Roll Button + Hover Spotlight Input

Uiverse-inspired `::before` upward ink wipe CTA paired with a height-matched `1.35em` vertical text-roll button (`translateY(-50%)` inside `prefers-reduced-motion: no-preference` with zero top-edge peeking) and a `:hover`/`:focus-within`-only radial spotlight border field.

```css
.roll-window { display: grid; place-items: center; height: 1.35em; overflow: hidden; }
.roll-inner > span { display: flex; align-items: center; justify-content: center; height: 1.35em; line-height: 1.35em; }
@media (prefers-reduced-motion: no-preference) {
  .roll-inner { transition: transform 240ms cubic-bezier(.22, 1, .36, 1); }
  .roll-btn:hover .roll-inner, .roll-btn:focus-visible .roll-inner { transform: translateY(-50%); }
}
```
