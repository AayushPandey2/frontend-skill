# Quality Gates & Anchored Scoring Rubric (0–100)

Score each component and generated website strictly from verified evidence (render screenshots, DOM checks, Playwright interaction assertions, `axe-core`, and usage validation). Mark missing tooling `NOT_RUN` (never count `NOT_RUN` as pass).

## Anchored Score Allocation (Total 100 Points)
1. **Usability & Functionality (0–25)**: `0` broken/dead control; `12` primary path only; `25` all flows, empty/invalid/loading/success recovery, and state synchronization verified.
2. **Visual Quality & Contextual Coherence (0–20)**: `0` generic Inter/flat white or mismatched theme; `10` legible hierarchy; `20` distinctive brief-aligned typography, layered surface texture/palette, and domain restraint.
3. **Accessibility (0–20)**: `0` critical/serious `axe-core` breaks or keyboard traps; `10` basic tabbing; `20` zero critical/serious `axe-core`, WCAG AA contrast (`>=4.5:1` / `>=3:1`), `:focus-visible`, ARIA contracts, `prefers-reduced-motion` static fallback.
4. **Responsive Behavior (0–10)**: `0` horizontal overflow at narrow widths; `5` wraps with minor friction; `10` zero overflow & clean ergonomic layout across `360`, `768`, `1280`, `1440` CSS px.
5. **Implementation Maintainability (0–10)**: `0` global CSS collisions/inline style spaghetti; `10` clean scoped rules, single source of truth state, semantic HTML.
6. **Performance & Motion Discipline (0–10)**: Zero heavy third-party runtime dependencies, fast clean render, zero layout-thrashing animations.
7. **Provenance & Traceability (0–5)**: `0` unrecorded sources; `5` complete `design-use-manifest.json`, verified licenses/MIT notices preserved, actual signature usage confirmed by `scripts/check-reference-usage.py`.

## Mandatory Hard Gates (Acceptance >= 85)
- `>= 85 / 100` anchored score AND:
- `0` console/page errors;
- `0` horizontal overflow (`360`, `768`, `1280`, `1440`);
- `0` `axe-core` critical or serious issues;
- `100%` task assertions interactive pass + keyboard focus visibility + `prefers-reduced-motion` static fallback;
- `100%` traceable `design-use-manifest.json` verified by `scripts/check-reference-usage.py`.
