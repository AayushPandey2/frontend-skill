# Surface Register: Operational Dense

High-information-density dashboards, admin consoles, analytics workbenches, CRMs, telemetry monitors, and back-office tools.

## Core Priorities

- **Scan Speed & Task Throughput:** Prioritize scannability, stable spatial anchors, and minimal clicks to frequent actions over decorative flourishes or full-bleed hero banners.
- **Tabular Precision:** Use `font-variant-numeric: tabular-nums` for KPIs, timestamps, currency, and table columns so vertical comparisons align cleanly.
- **Explicit State Coverage:** Every data view must handle loading skeletons, empty states with recovery actions, filtered zero-results states, inline validation errors, and network/permission failures.

## Visual & Structural Guidance

- Keep chrome quiet: use subtle neutral surface steps and hairline borders (`1px`) for structure; reserve saturated accent color for primary actions, active filters, and semantic status signals.
- Never encode status by color alone—pair status colors with clear text labels or distinct icons.
- Design persistent filter bars, sticky table headers, predictable row actions, and responsive mobile fallbacks (stacked detail cards or horizontal scroll with sticky key column) rather than overflowing multi-column tables.
- Support keyboard power-user flows (logical `Tab` order, `Escape` dismissal on drawers/modals, and non-conflicting shortcuts where requested).

## Verification Checklist

- High contrast (`>= 4.5:1` body/labels, `>= 3:1` UI boundaries) maintained in both light and dark modes.
- Zero horizontal page overflow at desktop and tablet/mobile breakpoints; table containers scroll cleanly inside their bounds.
- Destructive actions (delete, revoke, reset) require explicit confirmation with clear consequence wording.
