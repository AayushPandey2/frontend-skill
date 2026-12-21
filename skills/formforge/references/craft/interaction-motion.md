# Craft: Interaction & Motion

Semantic interactive controls, existing-component-first selection, complete UI state coverage, purposeful motion tiers, Brand Spine adaptation, and contextual review discipline.

## Existing-Component-First & Semantic Controls

- Inspect the repository first (`ff discover` / `project-inspector.mjs`). Extend or refine existing project components and already-installed headless primitives (Radix, Base UI, Reka UI, Ark UI, Headless UI) before adding any new library or duplicate component.
- Always use native semantic elements (`<button>`, `<a href>`, `<input>`, `<select>`, `<dialog>`, `<details>`, `<table>`) instead of clickable `<div>` or `<span>` substitutes.
- Implement every category-relevant interaction state visibly and consistently: `default`, `hover`, `:focus-visible`, `active`, `selected`, `disabled`, `loading`, `empty`, `error`, `success`, `expanded`, `collapsed`, `mobile`, `keyboard`, and `reduced-motion` (see `assets/catalog/component-taxonomy.json`).
- Verify license eligibility before `CODE_REUSE` (`PERMISSIVE_OSS` only; `BLOCKED` or `LICENSE_UNVERIFIED` sources like `hover.dev` are `INSPIRATION`-only) and record honest `visualInspectionStatus` (`METADATA_ONLY` or `SOURCE_INSPECTED` until rendered).

## Static vs. Animated Selection & Animation Metadata Contract

- Default to **static-first** or **micro-feedback** components for `operational-dense`, financial tables, checkout forms, error states, and long-form reading (`tier-0`/`tier-1`). Reserve expressive transitions (`tier-2`/`tier-3`) for `expressive-showcase` or product demos where motion clarifies spatial state or brand craft.
- Every non-trivial animation must satisfy the **Animation Metadata Contract**:
  - **Purpose & expected functional outcome:** What state change or orientation it clarifies.
  - **Trigger & properties:** Explicit trigger using compositor-friendly properties (`transform`, `opacity`, `clip-path`); avoid layout-thrashing (`width`, `height`, `top`, `left`).
  - **Duration & interruption:** Bounded duration matching `motionIntensity` (`tier-0`..`tier-3`) with clean cancellation/reversal on rapid input or `Escape`.
  - **Reduced-motion fallback:** Honor `@media (prefers-reduced-motion: reduce)` everywhere—remove parallax, shimmer loops, and spatial travel while preserving instant state swaps and full task operability. Prototype motion variants safely via `ff verify --experiment` (`kind: "motion"`) with clean revert before persistence.

## Brand Spine Adaptation & Anti-Generic Review

- Re-skin every reused or catalog component to the project Brand Spine: map colors to project tokens, apply project typography and `tabular-nums`, match `geometryRegime` (`sharp`, `crisp`, `soft`, `organic`) and `density`, and strip donor library defaults.
- Classify component review findings strictly:
  - **`HARD_REQUIREMENT`:** Existing-component-first compliance, native semantics/keyboard/focus-trap, `prefers-reduced-motion` fallback, verified license for `CODE_REUSE`, honest `visualInspectionStatus`, WCAG AA contrast.
  - **`CONTEXTUAL_WARNING`:** Unadapted donor defaults, hover-only tooltips without keyboard/touch support, expressive loops in `operational-dense` views, auto-advancing carousels without pause.
  - **`CREATIVE_REVIEW`:** Static vs. choreographed navigation in showcase sites, editorial gallery rhythm, micro-interaction easing personality.

## Interactive Scenes & Lifecycle Hygiene

- Any Canvas, WebGL, or `requestAnimationFrame` scene must implement `mount`, `update`, `pause`, `resume`, and `destroy` hooks, pause offscreen via `IntersectionObserver`, clean up timers/listeners, and provide a crisp static fallback.
