# Frozen Scoring Rubric (`EVAL_RUBRIC.md`)

Do not weaken or modify this rubric after freezing.

## 1. Mandatory Hard Rejection Gates

Any failure below rejects the build regardless of visual appeal:
1. **Zero build/runtime/network errors:** Zero console errors, zero uncaught page errors, zero blocked external network dependencies.
2. **Zero horizontal overflow:** `document.documentElement.scrollWidth <= document.documentElement.clientWidth` at `390×844`, `768×900`, and `1440×900`.
3. **Keyboard navigability & focus visibility:** Interactive controls reachable via `Tab`, operable by keyboard (`Enter`/`Space`/arrows), with visible `:focus-visible` outlines.
4. **`prefers-reduced-motion` support:** Animations/loops halt or honor `@media (prefers-reduced-motion: reduce)` without breaking content visibility or interactions.
5. **Contrast & accessibility (`axe-core`):** Zero `serious` or `critical` `axe-core` violations on initial and changed interactive states.
6. **`DENY_RULES.md` pass:** Zero violations of banned visual, typographic, layout, motion, or copy clichés.

## 2. Blinded Pairwise Visual Anchors (0–4 Scale)

Judges score each blinded candidate (`0` broken/absent, `1` major defect, `2` serviceable, `3` strong with minor flaws, `4` exceptional with concrete evidence) across five axes, citing explicit widths (`390`, `768`, `1440`) and states (`above`, `full`, `midscroll`, `focus`, `state`):

| Weight | Axis | 0 / 2 / 4 Anchors |
| --- | --- | --- |
| 25 | **Art Direction & Atmosphere** | generic or incoherent / cohesive palette & surfaces / unmistakable subject-driven material craft across states |
| 20 | **Originality & Anti-Slop** | cliché SaaS or repeated template / competent variation / distinct architecture & zero cliché inertia |
| 20 | **Typography & Hierarchy** | weak scale, cramped or clipped / readable roles & measure / optical balance, strong display contrast, crisp tabular data |
| 20 | **Interaction & Micro-Control Craft** | flat or broken controls / clear interactive feedback / tactile/kinetic/pointer/morphing signature control that works by pointer & keyboard |
| 15 | **Domain Fit & Responsive Integrity** | mismatched tone or awkward narrow reflow / fits domain at desktop & mobile / calibrated restraint or drama with disciplined 390/768/1440 composition |

## 3. Outer-Loop Promotion Rule

A candidate prompt mutation (`PROMPT.candidate.md`) is **ACCEPTED** only if:
1. Both control and challenger pass all mandatory hard gates (or challenger fixes a hard-gate failure without introducing any new regression); AND
2. Independent blinded pairwise judges select the challenger (`> 50%` win share with ties = `0.5`) with concrete visual/craft superiority across rendered screenshots.
