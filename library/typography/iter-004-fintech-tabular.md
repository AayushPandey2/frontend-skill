# Geometric Neo-Grotesque + Tabular Ledger (`iter-004`)

- **Domain**: Fintech operations (`Meridian Treasury`)
- **Mechanics**: Tight `-0.03em` display tracking with `tabular-nums` alignment across KPI cells, waterfall totals, and right-aligned currency columns.

```css
body { font: 400 .9375rem/1.5 var(--sans); font-variant-numeric: tabular-nums; }
td.num, th.num { text-align: right; font-family: var(--mono); font-weight: 700; white-space: nowrap; }
```
