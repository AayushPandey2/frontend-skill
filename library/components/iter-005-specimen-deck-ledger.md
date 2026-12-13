# `iter-005` — Specimen Deck + Acoustic Calibration Ledger

Two-part architectural component:
1. Interactive SVG ray-tracing cross-section deck with backed SVG span badges (`0 m`, `span/2`, `span`), an HTML legend strip (`.section-legend`, avoiding tiny scaled SVG axis labels), and compact 3-col tabs + 2-col `Prev/Next` steppers at `390px`.
2. Scrollable `tabular-nums` timber calibration ledger wrapped in a keyboard-focusable region (`tabindex="0" role="region" aria-label="..."`).

```html
<div class="section-legend">
  <span>STAGE SOURCE (1.2 M)</span>
  <span class="legend-axis" id="legend-span">CLEAR SPAN · 28.4 M</span>
  <span>BALCONY ROWS</span>
</div>
<div class="ledger-wrap" tabindex="0" role="region" aria-label="Timber acoustic calibration ledger">
  <table class="ledger-table">
    <caption>Timber Acoustic Calibration Ledger</caption>
    ...
  </table>
</div>
```
