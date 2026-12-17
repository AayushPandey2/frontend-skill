# Accessible Responsive Carousel

CSS scroll-snap responsive carousel with explicit previous/next controls, pagination indicators, keyboard arrow support, and reduced-motion instant snapping.

## Problem Solved
Allows browsing sequential media or cards across viewports without hijacking page scroll, hiding content, or triggering vestibular discomfort.

## When Appropriate
- Photography showcases, product media strips, or curated editorial highlights where sequential browsing is natural.
- Mobile-friendly horizontal shelves that adapt cleanly to multi-column desktop grids.

## When Inappropriate
- Critical primary CTAs, legal notices, or mission-critical dashboard controls that must stay simultaneously visible.
- Dense financial or operational comparison workflows where side-by-side scanning beats paging.

## Surface Registers
`editorial`, `immersive`, `product-led`

## Adaptation Guidance
- Use native CSS scroll-snap with visible peek of the next slide to communicate scrollability without decorative arrows-only cues.
- Disable auto-advance by default; if explicitly requested, pause on hover, focus-within, and prefers-reduced-motion: reduce.
- Match card aspect ratios, border radii, and indicator tokens strictly to the project Brand Spine.
