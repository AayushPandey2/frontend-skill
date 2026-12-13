# `iter-005` — Magnetic Offset Pull CTA

Pointer-reactive primary button combining crisp `3px 3px 0` architectural shadow offset with bounded cursor pull (`--tx`, `--ty`) disabled cleanly under `prefers-reduced-motion: reduce`.

```css
.mag-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: .5rem;
  min-height: 44px;
  padding: .6rem 1.25rem;
  border: 1px solid var(--moss-deep);
  background: var(--moss);
  color: #FFFFFF;
  transform: translate(var(--tx, 0px), var(--ty, 0px));
  box-shadow: 3px 3px 0 var(--espresso);
}
```

```js
if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  btn.addEventListener('pointermove', (e) => {
    const r = btn.getBoundingClientRect();
    btn.style.setProperty('--tx', `${Math.max(-6, Math.min(6, (e.clientX - r.left - r.width / 2) * 0.14)).toFixed(1)}px`);
    btn.style.setProperty('--ty', `${Math.max(-5, Math.min(5, (e.clientY - r.top - r.height / 2) * 0.14)).toFixed(1)}px`);
  });
}
```
