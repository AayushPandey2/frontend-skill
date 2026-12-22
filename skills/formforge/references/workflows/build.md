# Workflow: Build

Create a new page, website, web application, or reusable UI component with disciplined architecture and zero template collapse.

## When to Use

- Greenfield sites, landing pages, apps, storefronts, docs, or reusable UI primitives (`primaryIntent: "build"` or `"component"`).
- Do **not** use for full visual overhauls of existing apps ([Redesign Workflow](redesign.md)) or read-only reviews ([Audit Workflow](audit.md)).

## Procedure

1. **Inspect & Route:** Run `ff route --intent "<request>" --project <dir>` (and `ff doctor` to check runtime and optional media providers). If adding to an existing repo, run `ff extract --project <dir>` first so new code inherits existing tokens and conventions.
2. **Discover & Diverge:** Run `ff discover search --query "<domain>" --project <dir>` (add `--live` only when live approved sources are needed) to gather local patterns, component taxonomy guidance, and principles. For greenfield builds, formulate 3 structurally distinct concepts (or 1–2 under `--budget tight` with an explicit reason) and verify non-color divergence via `ff direction diverge --input <file>`.
3. **Lock Direction, Tokens & Visual Assets:** Persist `<project>/.formforge/design-direction.json` via `ff direction compose --input <file> --project <dir>`. Generate and verify tokens (`tokens.dtcg.json`, `tokens.css`, `tokens.tailwind.css`) via `ff tokens generate --seed <hex> --project <dir>` and `ff tokens verify --input <file>`. Record local imagery, wallpapers, and fonts in a visual manifest and run `ff assets audit --manifest <path> --project <dir>` to verify magic-byte formats, licenses, budgets, duplicates, and responsive variants.
4. **Implement, Experiment & Verify Honestly:** Build semantic HTML, WAI-ARIA controls, complete interactive states, and responsive mobile-to-desktop layouts concurrently without writing into `skills/formforge/`. Run `ff verify --url <url> [--sarif]` (or `--static-only` when browser unavailable). To tune visual/motion alternatives in-browser, use `ff verify --experiment <variants.json>` (`<= 3` variants, composite `--contact-sheet` + full-res review), export eligible CSS proposals via `--export-patch`, or hand off `FRAMEWORK_SOURCE`/`BUILDER_HANDOFF_REQUIRED` changes cleanly.

## Conditional Guides

- Read [Visual System](../craft/visual-system.md) for direction, OKLCH/DTCG tokens, background classes, wallpapers, and bundled fonts.
- Read [Interaction & Motion](../craft/interaction-motion.md) for component taxonomy, complex widgets, or motion tiers.
- Read [Engineering Quality](../craft/engineering-quality.md) when accessibility, responsive, asset budget, or performance constraints are active.
