# Migration Guide (v5 → v6)

## Key Changes from v5 to v6 (`v6.0.0-rc.1`)

- **Portable Zero-Dependency Runtime:** Replaced v5 npm dependencies (`ajv`, `ajv-formats`, `axe-core`, `playwright`, `postcss`) inside `skills/formforge/` with a zero-dependency Node.js `>=18.18.0` ESM runtime (**41 canonical modules across 10 domains**).
- **Canonical CLI Entrypoint:** Replaced legacy `skills/formforge/scripts/formforge.mjs` with [`skills/formforge/scripts/ff.mjs`](../skills/formforge/scripts/ff.mjs) (exact **9 top-level commands**: `doctor`, `route`, `extract`, `direction`, `tokens`, `discover`, `assets`, `verify`, `handoff`). Root [`scripts/formforge.mjs`](../scripts/formforge.mjs) forwards to `ff.mjs` and dispatches repository-level `benchmark`.
- **Envelope `v1.1.0`:** All commands emit structured JSON on stdout by default (`--json=false` for human-readable output), auto-offloading large payloads to `<project>/.formforge/artifacts/`.
- **Optional Browser & Audit Peers:** `playwright-core` and `axe-core` are optional `peerDependencies`; when absent, Formforge runs zero-dependency CDP Chromium (`live-cdp`) and built-in WCAG 2.2 DOM checks.
- **Immutable Skill Root:** All runtime state, tokens, extracted docs, checkpoints, and locks live under `<project>/.formforge/`. Nothing is ever written inside `skills/formforge/`.
- **Legacy Directories:** Old v5 `lib/lifecycle/`, `lib/review/`, and `lib/surgery/` modules are excluded from the canonical runtime and distribution tarball.
