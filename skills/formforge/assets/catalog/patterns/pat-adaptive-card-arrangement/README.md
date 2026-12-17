# Adaptive Card Arrangement

Purpose-built, varied-proportion content grid with container-aware reflow instead of uniform generic bento boxes.

## Problem Solved
Organizes heterogeneous summaries, media items, or product modules cleanly across viewports while preserving content priority and scannability.

## When Appropriate
- Product catalogs, resource libraries, portfolio indices, and summary dashboards with distinct item types.
- Responsive grids where card internal layout adapts to its container width via CSS Container Queries.

## When Inappropriate
- Linear prose essays or step-by-step tutorials that read better as continuous flow.
- Comparisons of uniform tabular attributes where a structured table is far easier to scan.

## Surface Registers
`product-led`, `editorial`, `operational`

## Adaptation Guidance
- Differentiate lead/featured cards through proportion and content depth rather than arbitrary neon borders.
- Constrain each card to 3-4 scannable fields (media/icon, title, concise summary, single metadata line).
- Use CSS container queries so featured horizontal cards gracefully switch to vertical stacking in narrow columns.
