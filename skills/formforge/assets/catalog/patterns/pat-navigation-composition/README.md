# Navigation Composition

Context-calibrated navigation architecture choosing between minimal top bar, structured rail, or command-assisted shell.

## Problem Solved
Matches navigation chrome weight to information architecture depth so users orient effortlessly without bloated headers or hidden critical paths.

## When Appropriate
- Any multi-page website, documentation portal, or web application needing clear wayfinding.
- Redesigns replacing overcrowded mega-menus or redundant double-header bars.

## When Inappropriate
- Single-step distraction-free checkout or authentication flows where external navigation causes drop-off.
- Embedded single-purpose widgets inside a host application.

## Surface Registers
`editorial`, `operational`, `product-led`, `documentation`

## Adaptation Guidance
- Cap top-level marketing navigation to 4-6 links plus 1 clear primary action.
- Use a persistent left rail for applications with 6+ workspaces or deep nested documentation trees.
- Pair deep app navigation with breadcrumbs and an optional keyboard command palette rather than multi-row headers.
