# Source Report: Uiverse & Uiverse Galaxy (MIT Archive)

- **Source URLs**: `https://uiverse.io/elements`, `https://github.com/uiverse-io/galaxy`
- **Pinned GitHub Commit**: `adbd2adde0a299a3956ea288fb444ec01891ca41` (`--depth 1` clone verified `2026-12-13`)
- **License**: MIT License (`Copyright (c) 2023 Uiverse.io`), archived verbatim at [uiverse-galaxy-MIT-LICENSE.txt](../licenses/uiverse-galaxy-MIT-LICENSE.txt).
- **Access Outcome**: **FULL SOURCE ACCESS** via official MIT GitHub repository (`3,802` HTML+CSS files across 11 folders: `Buttons` 1231, `Cards` 726, `Checkboxes` 171, `Forms` 180, `Inputs` 226, `Notifications` 23, `Patterns` 103, `Radio-buttons` 102, `Toggle-switches` 260, `Tooltips` 62, `loaders` 718).

## Audit Findings
- **Strengths**: Genuine community HTML+CSS mechanics (tactile button press depth, SVG stroke draw-on checkboxes, spring-like switch thumbs, geometric background patterns, border-beam / shimmer keyframes).
- **Common Upstream Defects Rejected or Adapted**:
  1. Missing `:focus-visible` indicators or `display: none` hiding native inputs without keyboard focus proxy styling.
  2. Missing `@media (prefers-reduced-motion: reduce)` and `@media (forced-colors: active)`.
  3. Unscoped global class names (`.button`, `.card`, `.input`, `.container`, `.switch`) and fixed `px` widths that overflow narrow `360px` viewports.
  4. Hardcoded color literals failing WCAG 4.5:1 text contrast on textured/light surfaces.
  5. Duplicate visual mechanics or broken external asset dependencies (`<img src>`, FontAwesome CDN comments, Tailwind utility-only markup without CSS).
- **Usage Policy**: Any selected Galaxy item keeps its exact verbatim HTML+CSS in `source/upstream.html`, raw SHA-256, author handle, upstream URL (`https://uiverse.io/<author>/<slug>`), pinned commit SHA, and MIT license notice, while `adapted/` scopes classes to `.ff-<id>`, wires semantic tokens, enforces WCAG contrast, adds full keyboard/`aria-*`/`<form>` validation behavior, and enforces reduced-motion support.
