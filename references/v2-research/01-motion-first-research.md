# Motion-First Reference Research Specification (V2)

**Research Date:** 2026-12-14  
**Policy:** Supersedes prior static-first motion guidance while retaining historical reports under `reports/`.

## Catalog Motion Composition
- Per family of 10 approved variants: **1–3 intentionally static** and **7–9 animated** (default: **2 static + 8 animated**, totaling `40` static + `160` animated across `20` core families = `200`).
- Static variants retain real functional states, keyboard contracts, and visible `:focus-visible` outlines.
- Animated variants MUST have visible, measurable, meaningful movement linked to a real state, gesture, scroll position, data update, or purposeful ambient effect (`transform`, `clip-path`, `stroke-dashoffset`, indicator glide, height/scale choreography) — color/opacity-only hover is insufficient.
- Every animated candidate MUST provide a working `@media (prefers-reduced-motion: reduce)` path and accessible non-animated fallback.

## Primary Implementation Sources (Acquisition Targets)
- **Uiverse / Uiverse Galaxy** (`https://github.com/uiverse-io/galaxy`): MIT CSS/HTML microinteractions (pin commit & retain notices).
- **Animate UI** (`https://animate-ui.com/docs/primitives`): Animated Radix/Base UI/React Aria primitives (semantics first).
- **Motion Primitives** (`https://motion-primitives.com/docs/morphing-dialog`, `text-morph`, `text-effect`, `dialog`; `https://github.com/ibelick/motion-primitives`).
- **Magic UI** (`https://magicui.design/docs/components`), **Aceternity UI** (`https://ui.aceternity.com/components`), **React Bits** (`https://reactbits.dev/c/backgrounds`), **21st** (`https://21st.dev/community/components/explore/animated-components`).
- **Behavior Foundations:** Radix (`https://www.radix-ui.com/primitives/docs/components`), native HTML (`<dialog>`, `<details>`, `popover`).
- **Creative Technique & Motion Runtimes:** Codrops Creative Hub (`https://tympanus.net/codrops/hub/`), Motion (`https://motion.dev/docs`), GSAP (`ScrollTrigger`, `Flip`, `matchMedia`), Rive, Three.js.

## Motion Profiles & Timing Ranges
- **Immediate feedback:** `80–160ms`
- **Ordinary state changes:** `140–260ms`
- **Overlays / modals:** `180–350ms`
- **Shared-element context transitions:** `250–600ms`
- **Narrative reveals:** `350–850ms`
- **Profiles:** `Quiet` (feedback only), `Product` (feedback + coordinated state), `Expressive` (product + signature entrance/choreography), `Immersive` (interactive canvas/narrative with explicit fallback).

## Search Escalation Triggers
Escalate only when: `<3` compatible local candidates remain after filtering, no candidate passes hard gates, retrieval fit `<80/100`, signature concept requires an absent technique, or novelty comparison flags stale repetition. Offline: use verified local candidates and log gaps honestly.
