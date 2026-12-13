# Condensed Industrial Grotesk + Tabular Mono (`iter-001`)

- **Domain**: Hardware launch (`Kestrel K-04 Field Audio Recorder`)
- **Why it works**: Condensed uppercase display tracks tightly (`-0.02em`) at `clamp(2.35rem, 4.4vw, 4.1rem)` over crisp `tabular-nums` monospace readouts.

```css
:root {
  --display: 'Barlow Condensed', 'DIN Condensed', 'Bahnschrift', 'Impact', sans-serif;
  --body: 'IBM Plex Sans', 'Segoe UI', system-ui, sans-serif;
  --mono: ui-monospace, 'SFMono-Regular', 'Cascadia Mono', monospace;
}
body { font: 400 1rem/1.52 var(--body); font-variant-numeric: tabular-nums; }
h1 { font: 700 clamp(2.35rem, 4.4vw, 4.1rem)/.94 var(--display); letter-spacing: -.02em; text-transform: uppercase; max-width: 15ch; }
```
