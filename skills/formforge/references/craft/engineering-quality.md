# Craft: Engineering Quality

WCAG 2.2 AA accessibility, responsive/mobile/i18n resilience, visual asset integrity, and client-side transfer performance.

## Accessibility (WCAG 2.2 AA)

- Maintain visible `:focus-visible` outlines, logical `Tab` order, skip-to-content links on multi-section pages, and `Escape` dismissal with focus restoration on modals, dialogs, and drawers.
- Provide unique accessible names on every interactive control, form field (`<label for>`), landmark (`<header>`, `<nav>`, `<main>`, `<footer>`), and informative SVG.
- Keep all functionality operable by keyboard alone without hover-only disclosures or motion dependencies.
- Use `ff tokens verify --target-level AA` for normative static WCAG 2.2 contrast validation (APCA is advisory only) and `ff verify --url <url>` (or `--inspect`) for rendered browser, keyboard, focus, reduced-motion, and `axe-core` evidence (baseline evidence only, never complete conformance proof).
- Persist validated CSS/token improvements only via `ff verify --export-patch` + `ff handoff apply-patch` (checkpointed `O_EXCL` locks, `MAD <= 3.0` parity, and conflict-aware rollback).

## Responsive, Mobile & i18n Resilience

- Design mobile, tablet, and desktop layouts concurrently with zero unintended horizontal overflow across canonical widths (`375px` to `1440px+`).
- Preserve logical DOM and focus order during responsive reflow; substitute overflowing wide tables with stacked cards or bounded horizontal scroll wrappers.
- Enforce `>= 44x44px` touch targets on primary mobile controls and avoid hover-only interactions on touch devices.
- Support 200% browser text zoom, long compound translations, and logical CSS properties (`margin-inline`, `padding-block`, `inset-inline`) for `dir="rtl"` compatibility.

## Visual Asset Integrity & Transfer Performance

- Ship only the components, icons, media, and fonts actually used on the page; keep bundled WOFF2 font sets strictly `<= 400 KB` (decimal `400,000` bytes) under verified `SIL OFL-1.1` or `Apache-2.0` licenses.
- Run `ff assets audit --manifest <path> --project <dir>` to verify local magic-byte headers (`png`, `jpeg`, `webp`, `avif`, `woff2`), declared dimensions, decimal-KB transfer budgets, SHA-256 duplicates, license gates, and responsive variants (`responsive-width` vs `art-direction`).
- Reserve image dimensions (`width`/`height` or `aspect-ratio`), lazy-load below-the-fold media, and preload only the primary above-the-fold hero asset when warranted.
- Check optional media providers (`sharp`, `cwebp`, `avifenc`, `vite-imagetools`, `next/image`, `astro:assets`, `ffmpeg`, `fonttools`) via `ff doctor`; never auto-install missing providers or conflate synthetic lab proxies with real-user Core Web Vitals.
