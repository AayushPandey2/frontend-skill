# Formforge

Formforge is a portable frontend engineering skill, catalog system, and browser-verified quality harness for planning, compiling, auditing, and gating web interfaces.

## Canonical Architecture

- **Portable Distribution Root:** All runtime code, schemas, central policies, catalog assets, kit adapters, templates, and documentation live inside [`skills/formforge/`](skills/formforge/SKILL.md).
- **Single Policy Authority:** Numeric thresholds live exclusively in [`skills/formforge/assets/policy/thresholds.json`](skills/formforge/assets/policy/thresholds.json), rules in [`rules.json`](skills/formforge/assets/policy/rules.json), and intent routing in [`routing.json`](skills/formforge/assets/policy/routing.json).
- **Catalog:** `169` validated asset packages across `23` categories (including `42` zero-harness-glue components across `20` UI families + `2` creative components, `25` design languages, and executable creative/motion/procedural modules).
- **Browser Audit & Persistent Gate:** `28` modular inspectors executed across `[320, 390, 768, 1024, 1440]` in Chromium + `axe-core`, backed by a SHA-256 cryptographic seal (`gate.json`) recording exact `verificationMode` and `nativeBuildExecuted` provenance, plus Chromium-less `extract-design`, `critique`, and `detect --sarif` CI scanning.

## Quick Install & Environment Requirements

- **Runtime:** Node.js `>= 22.0.0`, npm workspaces (`skills/formforge`, `studio`) with `5` skill dependencies (`ajv`, `ajv-formats`, `axe-core`, `playwright`, `postcss`), and local Chromium via Playwright for browser audits.
- **Recommended Install (Avoid ~`167 MiB` `.git` History):** Use a shallow clone (`git clone --depth 1 https://github.com/aayushpandey2/frontend-skill.git`) or install the standalone skill tarball (`formforge-skill-5.0.0.tgz`) built by `npm run build:distribution` (see [Distribution & Size Audit](docs/distribution.md)).

```bash
# Option A: Standalone skill tarball (recommended for agent sandboxes)
tar -xzf formforge-skill-5.0.0.tgz
npm ci --prefix formforge-skill --ignore-scripts --no-audit --no-fund
npx --prefix formforge-skill playwright install chromium

# Option B: Shallow repository checkout (npm workspaces)
git clone --depth 1 https://github.com/aayushpandey2/frontend-skill.git
cd frontend-skill && npm ci
```

- **Measured Cold Install Footprint:** `389,110` B (`380 KiB`) tarball (`1,191` files) extracts in `43 ms` (`5.4 MiB` source); `npm ci --ignore-scripts --no-audit --no-fund` (`PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`) finishes in `955 ms` (`25.6 MiB` `node_modules/`, `31.0 MiB` total before Chromium).
- **Hosted-Agent Sandbox Compatibility:**
  - **Without Chromium (lightweight mode):** `doctor`, `route`, `status`, `catalog *`, `init`, `plan`, `select`, `export tokens`, `compile` (default `vanilla` or `sidecar-bundle`), `extract-design`, `critique`, `detect --sarif`, `refine`, `repair`, `learn *`, `experiment ablate`, and `eval-pack sign|import` run cleanly without Chromium.
  - **Fail-Closed Operations:** `audit`, `prototype`, `eval-pack export`, `gate` without prior audit evidence, and `compile --native-build` without the target framework CLI in `node_modules/.bin` fail closed with `BLOCKED` (exit `3`). Full matrix in [Distribution & Size Audit](docs/distribution.md).

## Quick Start

```bash
node skills/formforge/scripts/formforge.mjs doctor --json
node skills/formforge/scripts/formforge.mjs route --intent "build a finance ledger" --json
node skills/formforge/scripts/formforge.mjs extract-design --project . --json
node skills/formforge/scripts/formforge.mjs detect --target src --sarif
```

Run repository validation and tests from checkout:

```bash
npm run validate
npm test
```

## Framework Adapter Verification Matrix & Limitations

| Adapter | Default `verificationMode` | Native Toolchain (`--native-build`) | What Runs by Default |
| :--- | :--- | :--- | :--- |
| `vanilla` | `native-build` | None required | Emits static HTML/CSS/ESM into `dist/` and audits directly in Chromium (`nativeBuildExecuted: false`). |
| `react` | `sidecar-bundle` | `vite` (`node_modules/.bin/vite`) | Emits `src/App.jsx` + sidecar `dist/` ESM bundle audited in Chromium; runs `vite build` when installed or fails closed (`BLOCKED`, exit `3`) with `--native-build`. |
| `next` | `sidecar-bundle` | `next` (`node_modules/.bin/next`) | Emits `app/*.jsx` App Router scaffold + sidecar `dist/` bundle audited in Chromium; runs `next build` when installed or fails closed (`BLOCKED`, exit `3`) with `--native-build`. |
| `vue` | `sidecar-bundle` | `vite` (`node_modules/.bin/vite`) | Emits `src/App.vue` SFC scaffold + sidecar `dist/` bundle audited in Chromium; runs `vite build` when installed or fails closed (`BLOCKED`, exit `3`) with `--native-build`. |
| `svelte` | `sidecar-bundle` | `vite` (`node_modules/.bin/vite`) | Emits `src/App.svelte` SFC scaffold + sidecar `dist/` bundle audited in Chromium; runs `vite build` when installed or fails closed (`BLOCKED`, exit `3`) with `--native-build`. |
| `astro` | `sidecar-bundle` | `astro` (`node_modules/.bin/astro`) | Emits `src/pages/index.astro` scaffold + sidecar `dist/` bundle audited in Chromium; runs `astro build` when installed or fails closed (`BLOCKED`, exit `3`) with `--native-build`. |

- **Unsupported Frameworks:** Unlisted frameworks fail closed with `BLOCKED` (exit `3`) in [`capabilities.json`](skills/formforge/assets/policy/capabilities.json).
- **Browsers:** `chromium` is supported locally; `firefox` and `webkit` are optional and fail closed with `BLOCKED` (exit `3`) unless locally installed.
- **Independent Review & Blind Evaluation:** Supports blinded single-run packets (`review request`), blind A/B comparator packets (`eval-pack export|sign|import`), Ed25519 signature verification, and honest `ACCEPTED_WITH_LIMITATIONS` until external blind evaluation criteria in [Evaluation Protocol](docs/evaluation-protocol.md) are met.

## Documentation

- [Architecture](docs/architecture.md)
- [Distribution & Size Audit](docs/distribution.md)
- [Evaluation Protocol](docs/evaluation-protocol.md)
- [Migration Guide](docs/migration.md)
- [Development Guide](docs/development.md)
- [Release & Benchmarks](docs/release.md)
- [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md)
