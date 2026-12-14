# Mobile Roadmap

## TRIGGER ALARM
Stop if touch targets overlap, horizontal overflow occurs, or safe areas clip primary actions.

## USE THIS WHEN
Use for mobile-first web flows, settings panels, account onboarding, and compact handheld task journeys.

## DO NOT USE THIS WHEN
Do not use desktop-wide multi-column tables without explicit mobile stacked equivalents.

## REQUIRED INPUTS
- Handheld task flow, touch controls, validation rules, and narrow viewport constraints.

## PROCEDURE
1. Design primary actions for comfortable thumb reach and clear visual confirmation.
2. Replace wide desktop controls with native-friendly drawers, segmented controls, or stacked cards.
3. Test 320px and 390px widths first alongside orientation and 200% zoom checks.
4. Keep motion crisp and lightweight; honor reduced-motion settings without losing state clarity.
5. Validate empty, validation-error, loading, and completion screens in sequence.

## VERIFICATION GATE
Verify touch activation, zero overflow at 320px and 390px, accessible names, and complete state transitions.
