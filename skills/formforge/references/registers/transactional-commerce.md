# Surface Register: Transactional Commerce

Storefronts, product listing pages (PLP), product detail pages (PDP), carts, checkout flows, and booking/ticketing interfaces.

## Core Priorities

- **Purchase Confidence & Clarity:** Surface price, availability, variant selection, shipping/return expectations, and total cost breakdown transparently without hidden fees or dark patterns.
- **Frictionless Conversion Path:** Keep primary purchase actions ("Add to cart", "Continue to checkout", "Confirm booking") unmistakable, reachable on mobile thumbs, and immediately responsive to variant/quantity changes.
- **Accurate Inventory & Validation:** Clearly indicate selected options (size, color, date/slot), out-of-stock states, inline form validation, and real-time subtotal/tax/shipping updates.

## Visual & Structural Guidance

- Show product media with clean aspect ratios, thumbnail switching, zoom/detail clarity, and descriptive `alt` text.
- Separate browsing chrome (filters, sort, search) from checkout focus—strip distracting navigation once the user enters checkout.
- Pair visual swatches (color, finish) with text labels so selection is unambiguous for color-vision and screen-reader users.
- Keep order summaries persistent on desktop and cleanly expandable on mobile.

## Verification Checklist

- Variant selectors, quantity steppers, cart drawers, and checkout forms are fully keyboard-operable with clear focus indicators and live-region status updates.
- Never fabricate fake urgency timers, false stock counts, or unverified customer reviews.
- Mobile viewports maintain `>= 44x44px` touch targets on primary transactional controls with zero horizontal overflow.
