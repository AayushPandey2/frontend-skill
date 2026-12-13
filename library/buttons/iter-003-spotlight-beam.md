# Pointer-Reactive Spotlight + Hairline Border-Beam Button (`iter-003`)

- **Domain**: Developer tool (`TraceDiff`)
- **Mechanics**: Tracks pointer `(x, y)` into CSS `--mx`/`--my` for a localized radial sheen inside a high-contrast dark teal surface without distracting from adjacent controls.

```js
btn.addEventListener('pointermove', (e) => {
  const r = btn.getBoundingClientRect();
  btn.style.setProperty('--mx', `${e.clientX - r.left}px`);
  btn.style.setProperty('--my', `${e.clientY - r.top}px`);
});
```
