# Decorative Rule Curtain Wipe (`iter-002`)

- **Mechanics**: Animate `clip-path` on a decorative `::after` hairline accent rather than clipping or dimming readable prose before scroll-trigger intersection.

```css
@media (prefers-reduced-motion: no-preference) {
  .curtain::after { content: ""; position: absolute; top: -1px; left: 0; right: 0; height: 2px; clip-path: inset(0 0 0 0); transition: clip-path 620ms cubic-bezier(.22, 1, .36, 1); }
  .curtain.pending::after { clip-path: inset(0 100% 0 0); }
}
```
