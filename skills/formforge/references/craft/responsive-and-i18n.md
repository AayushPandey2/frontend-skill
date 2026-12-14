# Responsive and i18n

Plan mobile, tablet, and desktop layouts concurrently with explicit component substitutions and localization resilience.

- Test every canonical policy width from `assets/policy/thresholds.json` with zero unintended horizontal overflow.
- Preserve logical DOM and focus order across responsive grid reflows and orientation changes.
- Provide equivalent mobile drawers or stacked cards instead of overflowing multi-column tables.
- Test 200% text zoom, long compound labels, and right-to-left (`dir="rtl"`) logical CSS properties.
- Verify touch targets and hover fallbacks on touch-enabled mobile contexts.
