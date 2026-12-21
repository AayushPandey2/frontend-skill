# Formforge (`v6.0.0-rc.1`)

Formforge is a portable, zero-dependency frontend design architecture, creative direction, token generation, asset auditing, browser verification, live experimentation, adaptive two-agent handoff, and benchmarking runtime (`agentskills.io`-compatible).

> **Status (`v6.0.0-rc.1`):** Hardened for Release Candidate review with improved CLI usability (`--help` examples, `--json=false` human output, clean subcommand error hints), complete `docs/getting-started.md`, rewritten v6 distribution/release/migration guides, 4 honest pilot examples under [`examples/`](examples/README.md), security/telemetry hardening from `beta.2`, and the 8-case regression corpus. Verified on **Linux (`x64`) + Node.js `v26.15.1` + Chromium `Chrome/160.0.8195.19`**; macOS, Windows, and older Node LTS lines are `UNVERIFIED`.

## What Formforge Can & Cannot Do

- **Can do:** Statically route and extract existing projects (`Vite`, `React`, `Next.js`, static HTML/CSS), generate OKLCH/DTCG/Tailwind v4 tokens with WCAG 2.2 contrast checks, audit local media/fonts/licenses, verify live rendered apps via zero-dep CDP Chromium (`live-cdp`) across viewports, run bounded clean-revert CSS experiments, apply conflict-aware rollback-protected patches, and manage durable two-agent handoff sessions with honest convergence/budget tracking.
- **Cannot do (or not included):** Does not bundle an internal LLM provider (agent turns run in the host or as explicitly labeled `simulated-test` turns), does not replace human/multimodal aesthetic judgment with CSS formulas (`visualQuality` stays `UNAVAILABLE` without an external critic report), does not perform manual screen-reader audits (`NOT_PERFORMED`), and does not fabricate field CWV or unexecuted competitor scores.

## Prerequisites & Installation

- **Node.js:** `>=18.18.0` (zero runtime dependencies in [`skills/formforge/package.json`](skills/formforge/package.json))
- **Optional:** Chromium/Chrome (`CHROME_PATH` or `npx playwright install chromium`), `playwright-core`, `axe-core`

```bash
git clone --depth 1 https://github.com/aayushpandey2/frontend-skill.git
cd frontend-skill
node skills/formforge/scripts/ff.mjs doctor --project . --json=false
```

See **[Getting Started](docs/getting-started.md)** for tarball installation, browser setup, configuration (`CHROME_PATH`, `FORMFORGE_HOST_CAPABILITIES`), workflows, and troubleshooting.

## Quick Start

```bash
node skills/formforge/scripts/ff.mjs doctor --project . --json=false
node skills/formforge/scripts/ff.mjs route --intent "Build a SaaS landing page" --project . --json=false
node skills/formforge/scripts/ff.mjs extract --project . --json=false
node skills/formforge/scripts/ff.mjs tokens generate --seed "#165c42" --project . --format all --json=false
node skills/formforge/scripts/ff.mjs verify --static-only --project . --json=false
node skills/formforge/scripts/ff.mjs verify --url http://127.0.0.1:4173 --project . --full-matrix --json=false
```

Run `ff <command> --help --json=false` for options and copy-pasteable examples on any command.

## 9-Command Portable Core (`skills/formforge/scripts/ff.mjs`)

| Command | Purpose |
| --- | --- |
| `doctor` | Node.js, skill bundle integrity, browser path, optional peers, media providers, and next-step hint. |
| `route` | Static project inspection, intent/scope/budget classification, and progressive L2 reads. |
| `extract` | Static extraction of framework, tokens, typography, and components into `DESIGN.md`. |
| `direction` | `compose`, `validate`, and `diverge` checks against `design-direction.schema.json`. |
| `tokens` | `generate` (OKLCH/DTCG/CSS/Tailwind v4) and `verify` (normative WCAG 2.2 + advisory APCA). |
| `discover` | Offline-first BM25 search (`list`, `get`, `search`) plus opt-in `--live` approved endpoints. |
| `assets` | Local `audit` for magic bytes, sizes, duplicates, variants, and license gating. |
| `verify` | Browser/static verification (`live-playwright`, `live-cdp`, `degraded-file-url`, `static-only`), `--inspect`, `--experiment`, `--contact-sheet`, `--export-patch`, `--sarif`. |
| `handoff` | 16 subcommands (`init`, `status`, `checkpoint`, `resume`, `enqueue`, `resolve`, `evaluate`, `budget`, `stop`, `done`, `seal`, `apply-patch`, `lock`, `unlock`, `protect`, `rollback`). |

Repo-level benchmarking is available via `node scripts/formforge.mjs benchmark <list|run|evaluate|compare|report|inspect>` (keeping the portable core strictly at 9 commands).

## Examples, Verification & Release Checks

- **Examples & Pilots:** [`examples/README.md`](examples/README.md) (Pilots A, B, D, E + minimal Vite/React sample project)
- **Validation & Tests:**
  - `npm run validate` (`tools/validate-repo.mjs`)
  - `npm run test:alpha1` … `npm run test:alpha7`, `npm run test:beta1`, `npm run test:beta2`, `npm run test:beta3`
  - `npm run test:routing` (60 labeled cases)
  - `npm run build:distribution` & `npm run smoke:install`
  - `npm run check:release-readiness` (`tools/release-readiness.mjs`)

## Compatibility Matrix

| Environment | Status | Notes |
| --- | --- | --- |
| Linux (`x64`), Node `v26.15.1`, Chromium `Chrome/160.0.8195.19` | `VERIFIED` | Zero optional deps, `live-cdp` backend |
| macOS (`darwin/arm64`, `darwin/x64`) | `UNVERIFIED` | Not runtime-tested in this environment |
| Windows (`win32/x64`) | `UNVERIFIED` | Not runtime-tested in this environment |
| Node.js `18.18.x`, `20.x`, `22.x` | `UNVERIFIED` | RFC 6455 fallback & zero `import.meta.dirname` used; not runtime-tested on older Node lines here |

## Documentation

- [Getting Started & Troubleshooting](docs/getting-started.md)
- [Examples & Pilot Artifacts](examples/README.md)
- [Architecture](docs/architecture.md)
- [Development Guide](docs/development.md)
- [Distribution & Sandbox Compatibility](docs/distribution.md)
- [Release Readiness Protocol](docs/release.md)
- [Migration Guide (v5 → v6)](docs/migration.md)
- [Benchmark Protocol](benchmarks/protocol.md)
- [Changelog](CHANGELOG.md)
- [Skill Entrypoint (`SKILL.md`)](skills/formforge/SKILL.md) & [References Index](skills/formforge/references/INDEX.md)
- [License](LICENSE) & [Third-Party Notices](skills/formforge/THIRD_PARTY_NOTICES.md)
