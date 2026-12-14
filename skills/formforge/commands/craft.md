# Build and verify a complete surface

## Trigger

`/formforge craft [target]`

## Required Context Read

Read the brief, shared components, data contract and project test scripts.
[reference-pipeline](../references/reference-pipeline.md) · [catalog-index](../references/catalog-index.md) · [fonts-and-type-systems](../references/fonts-and-type-systems.md) · [verification-and-critique](../references/verification-and-critique.md)

## Execution Steps

1. Parse the brief, classify into a roadmap under `roadmaps/`, and run `scripts/resolve-references` (or inspect [catalog-index](../references/catalog-index.md) offline) to select coherent visual tokens and top-3 component candidates.
2. Lock `design-tokens.css`, open the selected local `adapted/` component files and `README.md` BEFORE writing code, adapt into one cohesive token system without global CSS leaks, and emit `design-use-manifest.json` + `audit-workspace/` with preserved license notices.
3. Implement semantic HTML, working interactive states, empty/error recovery, keyboard contracts, and `prefers-reduced-motion` fallbacks across `360`, `768`, `1280`, and `1440` CSS px.
4. Run `scripts/audit-generation`, `scripts/verify-usage`, `scripts/audit-motion.mjs`, `scripts/verify-site.mjs`, and G01–G08; fix all P0/P1 defects and re-verify.

## Hard Guardrails

Respect existing APIs, user style pins, and licenses. Never claim reference usage from comments alone. Keep every flow usable without optional motion.

## Output Format

Report the working route, selected reference IDs, `design-use-manifest.json` verification, changed files, G01–G08 evidence (`0–100` score), and remaining gaps.
