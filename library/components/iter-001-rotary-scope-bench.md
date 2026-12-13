# Calibrated Rotary Gain Dial + Canvas Oscilloscope (`iter-001`)

- **Mechanics**: ARIA `role="slider"` rotary pot with SVG radial detent ticks, horizontal pointer drag, keyboard `ArrowLeft`/`ArrowRight`/`Home`/`End` steps, coupled to an offline `<canvas>` waveform + dBFS peak estimator that freezes animation cleanly under `prefers-reduced-motion`.

```js
dial.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); setGain(state.gain + 3); }
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); setGain(state.gain - 3); }
  else if (e.key === 'Home') { e.preventDefault(); setGain(12); }
  else if (e.key === 'End') { e.preventDefault(); setGain(66); }
});
```
