# Motion and Scenes

Design motion as meaningful state feedback, spatial orientation, or subject choreography rather than generic entrance fades.

- Derive motion personality, easing, and duration budgets directly from Design DNA.
- Respect `prefers-reduced-motion: reduce` everywhere while keeping content and interactive tasks fully operational.
- Enforce `mount`, `update`, `pause`, `resume`, and `destroy` lifecycle hooks on Canvas and WebGL effects.
- Pause offscreen ambient animations, clean up listeners and timers, and cap live WebGL contexts per `assets/policy/thresholds.json`.
- Verify observable motion deltas across before, mid-transition, settled, and rapid-interruption states in a real browser.
