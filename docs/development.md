# Development Guide

## Environment Setup

Install dependencies cleanly across the npm workspace (`skills/formforge` and `studio`):

```bash
npm ci
```

Install Chromium via Playwright if not already cached locally (`npx playwright install chromium`).

## Available Commands

- `npm run validate` — validates `SKILL.md` line limits, schema compilation, ESM import cycles, Markdown links, procedural headings, 44-rule parity, non-broken `rules.json` test pointers, and package scripts.
- `npm run test:unit` — runs unit, regression parity, and integration suites.
- `npm run test:routing` — tests alias uniqueness and command/intent routing.
- `npm run test:catalog` — validates catalog schemas, hashes, licenses, knowledge graph edges, zero `#ff-log` glue, and selective exports.
- `npm run test:browser` — runs Playwright adapter, choreography, Studio, `eval-pack`, and 28-inspector Chromium suites.
- `npm run test:mutation` — executes the 12-category mutation fault matrix.
- `npm run test:install` — builds distribution bundle and tests standalone installation in spaced directories outside the repo.
- `npm run build:distribution` — writes distributable `skills/formforge` package into `dist/formforge-skill/`, standalone archive `dist/formforge-skill-5.0.0.tgz`, and SHA-256 `dist/manifest.json`.
- `npm run benchmark` — executes rendered benchmark evaluation into `.formforge/v5/benchmarks/` and refreshes `benchmarks/baselines/v5-benchmark-summary.json` and `benchmarks/baselines/v5-ablation-summary.json`.
- `node skills/formforge/scripts/formforge.mjs extract-design --project <path>` — extracts `DESIGN.md` tokens and component inventory from an existing repository.
- `node skills/formforge/scripts/formforge.mjs critique --project <path>` — runs perception heuristics and static defect critique on existing UI sources.
- `node skills/formforge/scripts/formforge.mjs detect --target <path> --sarif` — emits SARIF v2.1.0 static findings for CI without Chromium.
- `node skills/formforge/scripts/formforge.mjs eval-pack export|sign|import` — exports blinded side-by-side packets from unseen briefs and imports Ed25519-signed reviewer judgments per [`docs/evaluation-protocol.md`](evaluation-protocol.md).
- `npm run studio` — starts optional local Formforge Studio UI.
