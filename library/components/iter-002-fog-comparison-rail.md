# Before/After Fog Comparison Slider + Pinned Chapter Rail (`iter-002`)

- **Mechanics**: Synchronized CSS `--fog` `clip-path` mask, divider handle, native `<input type="range">` (`ArrowLeft`/`ArrowRight`), and preset buttons whose polarity (`15% -> 18.4 NM` left to `85% -> 0.8 NM` right) matches track labels.

```js
function setSplit(val) {
  const clamped = Math.min(85, Math.max(15, Number(val)));
  fogLayer.style.setProperty('--fog', `${clamped}%`);
  const nm = Math.max(0.8, 18.4 - ((clamped - 15) / 70) * 17.6).toFixed(1);
  readout.textContent = `${clamped >= 70 ? 'THICK FOG' : clamped >= 35 ? 'MIST' : 'CLEAR'} ${clamped}% · ${nm} NM EFFECTIVE`;
}
```
