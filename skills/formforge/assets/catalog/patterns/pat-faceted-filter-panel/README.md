# Faceted Filter Panel & Mobile Drawer

Composable multi-facet filter panel with live result counts, removable active filter chips, clear-all reset, and responsive mobile bottom-sheet or drawer transformation.

## Problem Solved
Enables fast narrowing of catalogs, dashboards, or search results across desktop and mobile without overwhelming the primary content viewport.

## When Appropriate
- E-commerce catalogs, operational tables, documentation search, and directory views with 3+ orthogonal filter facets.
- Responsive apps needing a persistent desktop filter rail that collapses into an accessible mobile drawer.

## When Inappropriate
- Simple 2-3 option toggles where segmented controls or inline pill tabs are faster.
- Linear editorial articles or focused checkout flows.

## Surface Registers
`operational`, `product-led`, `documentation`

## Adaptation Guidance
- Render active filters as removable chips above the result set alongside an always-reachable Clear All control.
- Provide a dedicated zero-match empty state that offers one-click filter reset rather than a blank canvas.
- Adapt facet density, border hairlines, and chip geometry to the project Brand Spine tokens.
