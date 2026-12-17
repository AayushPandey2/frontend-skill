# Responsive Layout Transformation

Intentional cross-breakpoint structural transformation that adapts density, navigation, and media crops per viewport class.

## Problem Solved
Prevents brittle desktop-shrunk mobile pages by defining how multi-column structures, tables, and chrome transform cleanly across phone, tablet, and desktop.

## When Appropriate
- All responsive web applications and content sites serving mobile, tablet, and desktop users.
- Complex sections such as comparison tables, filter sidebars, and multi-column headers that cannot simply stack naively.

## When Inappropriate
- Fixed-viewport embedded kiosk or print-only layouts where dynamic reflow is not used.

## Surface Registers
`editorial`, `operational`, `immersive`, `product-led`, `documentation`

## Adaptation Guidance
- Transform filter sidebars into a single 'Filters' trigger + bottom sheet/drawer on mobile rather than pushing primary content below 400px of checkboxes.
- Transform wide data tables into prioritized key-value rows or horizontal scroll regions with sticky identifier columns.
- Scale type and section padding fluidly with clamp() so tablet viewports feel intentional rather than cramped.
