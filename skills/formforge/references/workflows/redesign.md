# Workflow: Redesign

Overhaul an existing page, section, or full product interface while preserving required application logic, routes, and brand pins.

## When to Use

- Full-product visual overhauls (`scope: "major-redesign"`) or targeted section/page revamps (`scope: "section-redesign"`).
- Do **not** use when the user forbids redesigning or only asks for targeted fixes ([Refine Verbs](refine-verbs.md)) or read-only reporting ([Audit Workflow](audit.md)).

## Procedure

1. **Extract Existing System First:** Run `ff extract --project <dir>` to inventory frameworks, CSS/Tailwind tokens, typography, and components into `<project>/.formforge/extracted-design/DESIGN.md` without executing untrusted project code.
2. **Lock Preservation Boundaries & Direction:** Honor every extracted `preservationRecommendations` item and user constraint (`preserve-application-logic`, `preserve-visual-tokens`, `no-new-dependencies`). Use `ff discover search --project <dir>` for compositional patterns, evaluate concept divergence (`ff direction diverge`), and compose `<project>/.formforge/design-direction.json` (`ff direction compose`) with `preserveExisting: true` when brand colors are pinned.
3. **Generate Tokens & Audit Visual Assets:** Run `ff tokens generate --seed <hex> --project <dir>` (passing `--preserve-brand` if brand hues are locked) and validate WCAG 2.2 AA contrast via `ff tokens verify --input <file>`. Audit local media, wallpapers, fonts, licenses, and responsive variants via `ff assets audit --manifest <path> --project <dir>` without mutating input assets.
4. **Implement Staged Overhaul, Experiment & Verify:** Harmonize `section-redesign` with adjacent surfaces; migrate `major-redesign` in verifiable slices preserving routes, state, keyboard accessibility, and responsive reflow. Run project tests/builds plus `ff verify --url <url> --direction .formforge/design-direction.json` (and `--inspect` / `--experiment` + full-res contact-sheet review when comparing layout/token options). Export eligible patches with `--export-patch` and persist `DIRECT_TOKEN`/`DIRECT_CSS` via `ff handoff apply-patch`, handing off `FRAMEWORK_SOURCE` updates to the Builder.

## Conditional Guides

- Read [Visual System](../craft/visual-system.md) to restructure tokens, typography, wallpapers, and layout hierarchy cleanly.
- Read [Engineering Quality](../craft/engineering-quality.md) to prevent accessibility, mobile overflow, or asset/performance regressions.
