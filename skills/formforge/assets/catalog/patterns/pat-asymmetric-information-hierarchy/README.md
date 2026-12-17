# Asymmetric Information Hierarchy

Deliberately weighted 4/8 or 5/7 split grid that pairs sticky contextual framing with flowing detail.

## Problem Solved
Clarifies primary vs. secondary information without repetitive symmetrical card grids, guiding eye flow from summary anchors to deep content.

## When Appropriate
- Case studies, feature breakdowns, and comparative narratives with a stable thesis and multi-step supporting evidence.
- Desktop viewports where a sticky index or thesis rail improves orientation while scrolling.

## When Inappropriate
- Equal-weight catalogs or directories where items must be compared side by side on identical footing.
- Narrow mobile viewports without a clean single-column reflow plan.

## Surface Registers
`editorial`, `product-led`, `documentation`

## Adaptation Guidance
- Use a 12-column CSS grid (e.g., 4/8 or 5/7 split) with a generous column gap rather than hairline boxes everywhere.
- Keep the narrow anchor column concise so sticky behavior never clips on short viewports.
- Disable sticky positioning below 900px and transition cleanly into vertical flow.
