# Development Guide

## Environment Setup

Install dependencies cleanly inside the standalone skill package:

```bash
npm ci --prefix skills/formforge
```

Install Chromium via Playwright if not already cached locally (`npx --prefix skills/formforge playwright install chromium`).

## Available Commands

- `npm run validate` — validates `SKILL.md` line limits, schema compilation, ESM import cycles, Markdown links, procedural headings, parity completeness, and package scripts.
- `npm run test:unit` — runs unit, regression parity, and integration suites.
- `npm run test:routing` — tests alias uniqueness and command/intent routing.
- `npm run test:catalog` — validates catalog schemas, hashes, licenses, dependency closures, and selective exports.
- `npm run test:browser` — runs Playwright adapter, choreography, Studio, and 28-inspector Chromium suites.
- `npm run test:mutation` — executes the 12-category mutation fault matrix.
- `npm run test:install` — builds distribution bundle and tests standalone installation in spaced directories outside the repo.
- `npm run build:distribution` — writes distributable `skills/formforge` package into `dist/`.
- `npm run benchmark` — executes rendered benchmark evaluation into `.formforge/v5/benchmarks/`.
- `npm run studio` — starts optional local Formforge Studio UI.
