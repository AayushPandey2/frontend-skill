# Dense Financial & Operational Data Table

High-density tabular grid with sticky headers, tabular-nums alignment, keyboard row navigation, inline sort controls, and mobile horizontal scroll or card reflow.

## Problem Solved
Presents multi-column financial, telemetry, or ledger datasets with rapid numeric scanning, predictable alignment, and zero visual clutter.

## When Appropriate
- Financial dashboards, portfolio ledgers, trading monitors, and operational consoles comparing 5+ numeric attributes.
- High-frequency workflows requiring sorting, column pinning, row selection, and keyboard traversal.

## When Inappropriate
- Editorial storytelling or marketing comparisons with fewer than 4 items where cards or prose scan better.
- Media-first galleries where visual thumbnails dominate over numeric columns.

## Surface Registers
`operational`, `product-led`

## Adaptation Guidance
- Enforce font-variant-numeric: tabular-nums and right-align numeric/currency columns; left-align text labels.
- Limit row height to 36-44px in dense mode and use 1px hairline borders instead of heavy zebra striping or drop shadows.
- Preserve sticky headers with opaque surface tokens matching the Brand Spine and provide a horizontal scroll shadow or mobile summary stack.
