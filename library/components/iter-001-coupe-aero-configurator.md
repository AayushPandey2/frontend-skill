# `iter-001` — Concentric Coupe Configurator (`14px` / `8px`) & Live Aero Balance

Concentric `14px` outer deck wrapping an `8px` recessed coupe SVG viewport (wheel arches, spoked rims, calipers, live front splitter, rear diffuser fins, louver ducts, dynamic `CD` + front/rear `BAL` telemetry).

```js
const totalDown = frontDown + rearDown;
const frontPct = Math.round((frontDown / totalDown) * 100);
dragReadout.textContent = `CD\u00A0${cd.toFixed(2)} · BAL\u00A0${frontPct}/${100 - frontPct}`;
```
