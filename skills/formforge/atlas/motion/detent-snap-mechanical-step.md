---
id: FF-TECH-0062
schema_version: 1
kind: technique
title: "Detent snap mechanical step"
summary: "A short monotonic step settles a hardware lever into a visibly labeled detent."
category: motion
status: active
compatibility: "Native HTML and CSS or local SVG. Place the lever directly into its settled state under reduced motion."
entry_type: technique
taste_theme: "T02 — Industrial Hardware Instrument"
select_when:
- "A mode change has a fixed set of mechanical positions."
- "The transition helps correlate the control and readout."
avoid_when:
- "A delayed animation would block successive toggles."
- "A spring bounce would suggest an unreliable lock."
parameters:
- 'Fixed: The system state updates immediately on activation.'
- 'Variable: Use a 90ms monotonic deceleration with no overshoot.'
- 'Fallback: Place the lever directly into its settled state under reduced motion.'
responsive: "At 390px, use a compact horizontal marked step with the value below. At 1440px, align the lever detent with the value on an instrument scale."
purposes: [OPERATE, LEARN]
ambition: [RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: simple
visual_complexity: moderate
interaction: "Native switch or radio activation updates the readout and retargets any pending transition."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Keep a static visible focus outline and label the selected position. Keep focus visible and preserve the settled state under reduced motion."
performance: "Transition only the lever transform and preserve the hit box."
---

# Detent snap mechanical step

## Taste Signature

A compact lever snaps into a machined notch with no bounce. The readout changes immediately and the
mechanism catches up within one short beat.

## Mechanism

Use CSS `transform` on an inner lever tied to `:checked` or DOM state. Add a 90ms critically damped-style easing such as `cubic-bezier(0.18, 0.72, 0.22, 1)`
under `prefers-reduced-motion: no-preference`. Keep the hit target stationary.

## Failure Modes & Guardrails

- The lever hesitates before responding → commit the state before motion starts.
- Rapid toggles leave an old position queued → let CSS retarget the current transform.
