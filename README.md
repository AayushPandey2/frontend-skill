# Formforge V5

Formforge is a portable frontend engineering skill, catalog system, and browser-verified quality harness for planning, compiling, auditing, and gating web interfaces.

## Canonical Architecture

- **Portable Distribution Root:** All runtime code, schemas, central policies, catalog assets, kit adapters, templates, and documentation live inside [`skills/formforge/`](skills/formforge/SKILL.md).
- **Single Policy Authority:** Numeric thresholds live exclusively in [`skills/formforge/assets/policy/thresholds.json`](skills/formforge/assets/policy/thresholds.json), rules in [`rules.json`](skills/formforge/assets/policy/rules.json), and intent routing in [`routing.json`](skills/formforge/assets/policy/routing.json).
- **Catalog:** `329` validated asset packages across `23` categories (including `200` primitive UI variants following the 1–3 static / 7–9 animated per-family split, `25` design languages, and executable creative/motion/procedural modules).
- **Browser Audit & Persistent Gate:** `28` modular inspectors executed across `[320, 390, 768, 1024, 1440]` in Chromium + `axe-core`, backed by a SHA-256 cryptographic seal (`gate.json`).

## Quick Start

```bash
node skills/formforge/scripts/formforge.mjs doctor --json
node skills/formforge/scripts/formforge.mjs route --intent "build a finance ledger" --json
```

Run repository validation and tests from checkout:

```bash
npm run validate
npm test
```

## Implemented vs. Unavailable Support

- **Framework Adapters:** `vanilla`, `react`, `next`, `vue`, `svelte`, and `astro` are implemented and browser-verified; unlisted frameworks fail closed with `BLOCKED` (exit `3`) in [`capabilities.json`](skills/formforge/assets/policy/capabilities.json).
- **Browsers:** `chromium` is supported locally; `firefox` and `webkit` are optional and fail closed with `BLOCKED` (exit code `3`) unless locally installed.
- **Independent Review:** Supports blinded candidate packets (`review request`), Ed25519 signature verification (`review ingest`), and explicit `ACCEPTED_WITH_LIMITATIONS` when external evaluators are absent.

## Documentation

- [Architecture](docs/architecture.md)
- [Migration Guide](docs/migration.md)
- [Development Guide](docs/development.md)
- [Release & Benchmarks](docs/release.md)
- [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md)
