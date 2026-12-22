# Workflow: Refine Verbs

Surgical, low-blast-radius refinement passes for existing interfaces using 6 canonical verbs. Preserve existing application logic, routing, Brand Spine tokens, and unrelated surfaces.

## Before Editing

1. Run `ff route --intent "<request>" --project <dir>` and respect `scope` (`bugfix`, `polish`, `incremental`, or `feature-addition`) and `budgetProfile`. Skip full concept exploration and token regeneration for `bugfix` and targeted `polish` passes.
2. Run `ff extract --project <dir>` and inspect existing project components first (`project-inspector.mjs` / `ff discover`) before adding any component or dependency. Extend or refine existing components in place and adapt all states to the project Brand Spine; use `ff tokens verify --input <file>` for contrast checks.

## The 6 Canonical Refine Verbs

- **`bolder`:** Amplify visual hierarchy, focal contrast, display-to-body scale ratio, and primary CTA prominence without breaking WCAG contrast or adding gratuitous clutter.
- **`quieter`:** Reduce visual noise by stripping redundant borders, heavy drop shadows, competing accent hues, decorative badges, and gratuitous motion in dense/editorial views; rely on whitespace and subtle neutral surface steps.
- **`distill`:** Remove redundant sections, duplicate CTAs, verbose boilerplate copy, and low-value chrome so the core user task stands out clearly.
- **`harden`:** Fix bugs, edge cases, WCAG 2.2 AA accessibility gaps, keyboard/focus traps, missing interaction states (`:focus-visible`, `disabled`, `loading`, `empty`, `error`, `reduced-motion`), and defensive layout overflows.
- **`clarify`:** Improve scannability, information architecture, microcopy specificity (verb-object labels), form validation feedback, and tabular/data legibility (`tabular-nums`).
- **`adapt`:** Extend or tailor existing components and layouts for responsive mobile/tablet breakpoints, dark mode, 200% zoom, `prefers-reduced-motion` (instant state swaps), or `dir="rtl"` / i18n layouts.

## Review Signals & Execution Rules

- Separate findings into **`HARD_REQUIREMENT`** (accessibility, keyboard, reduced-motion, existing-component preservation, verified license for `CODE_REUSE`, honest inspection status), **`CONTEXTUAL_WARNING`** (unadapted library defaults, hover-only tooltips, motion overload in dense apps), and **`CREATIVE_REVIEW`** (easing personality, choreography taste).
- Any motion change must preserve the Animation Metadata Contract (purpose, trigger, compositor properties, duration, interruption, reduced-motion fallback, expected functional outcome).
- Keep diffs minimal, reversible, and scoped strictly to the requested defect or verb. Never silently trigger a full redesign or introduce new dependencies during a `refine` pass. When tuning live styles, run `ff verify --experiment <variants.json>` (`<= 3` variants, clean revert + full-res `--contact-sheet` review), `--export-patch <variantId>` (5-class patchability), and `ff handoff apply-patch` for checkpointed, rollback-safe `DIRECT_TOKEN`/`DIRECT_CSS` persistence; re-run project tests/builds and `ff verify --url <url>`.
