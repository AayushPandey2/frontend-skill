# System UI Sans + Strict Tabular Monospace (`iter-003`)

- **Domain**: Developer tool (`TraceDiff`)
- **Mechanics**: Tightly tracked sans headline (`-0.03em`) paired with `font-variant-numeric: tabular-nums` monospace columns, inline `<code class="inline-code">` chips, and right-aligned numeric latencies.

```css
body { font: 400 .9375rem/1.5 var(--sans); font-variant-numeric: tabular-nums; }
.diff-table td.num { font: 700 .875rem/1.3 var(--mono); text-align: right; white-space: nowrap; }
```
