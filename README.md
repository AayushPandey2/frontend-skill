# Formforge (`v6.0.0-alpha.4`)

Formforge is a portable, zero-dependency frontend design architecture, routing, extraction, creative direction, token generation, discovery, and visual asset auditing runtime.

> **Milestone Status (`v6.0.0-alpha.4`):** Extends the `alpha.1`–`alpha.3` foundation with **7 implemented CLI commands** (adding `ff assets audit`), **22 canonical zero-dependency runtime modules across 8 domains**, pure-ESM magic-byte inspection (`PNG`, `JPEG`, `WebP`, `AVIF`, `WOFF2`, `SVG`), deterministic license & provenance gating (`license-policy.json`), 8-category component taxonomy (`component-taxonomy.json`) with 16 v6 patterns, 5 bundled SIL OFL-1.1 WOFF2 fonts (`105,228` bytes total `<= 400,000`-byte cap, zero Fontshare), optional media provider detection in `ff doctor` (`sharp`, `cwebp`, `avifenc`, `vite-imagetools`, `next/image`, `astro:assets`, `ffmpeg`, `fonttools`), a 30-source registry, and a lightweight `SKILL.md` (`33` lines, `585` estimated tokens; max L2 initial read `1,399` estimated tokens across all 10 benchmark tasks). Remaining future commands (`verify`, `handoff`) remain honestly marked `UNAVAILABLE_IN_MILESTONE` (exit `3`) until `v6.0.0-alpha.5` and `v6.0.0-alpha.6`.

## Requirements

- **Node.js:** `>=18.18.0` (verified on `v18.20.4`)
- **Runtime Dependencies:** Zero third-party runtime dependencies in [`skills/formforge/package.json`](skills/formforge/package.json) (`dependencies: {}`). Optional browser audit peers (`playwright-core`, `axe-core`) are declared via `peerDependencies` and `peerDependenciesMeta`.

## Implemented in `v6.0.0-alpha.4`

- **Portable CLI & Root Forwarder:** [`skills/formforge/scripts/ff.mjs`](skills/formforge/scripts/ff.mjs) and [`scripts/formforge.mjs`](scripts/formforge.mjs) supporting `--help`, `--version`, and `--json` (default `true`; `--json=false` for human-readable output), emitting a single validated Envelope `v1.1.0` JSON object per invocation.
- **7 Implemented Domain Commands:**
  - `ff doctor --project <dir>` — Checks Node.js runtime compatibility, skill bundle integrity, command availability, optional browser/audit peers, and 8 optional media providers (`sharp`, `cwebp`, `avifenc`, `vite-imagetools`, `next/image`, `astro:assets`, `ffmpeg`, `fonttools`) with honest runtime-compatibility reporting and zero auto-installation or external network calls.
  - `ff route --intent "<request>" --project <dir>` — Statically inspects the project and classifies primary/secondary intents, exploration scope, budget profile, surface registers, design dimensions, recommended commands (including `ff assets audit` for build/redesign/audit workflows), and progressive L2 reference reads using [`routing.json`](skills/formforge/assets/policy/routing.json).
  - `ff extract --project <dir>` — Statically extracts existing frameworks, CSS/Tailwind tokens, typography, and components with line-level provenance into `<project>/.formforge/extracted-design/DESIGN.md` and `<project>/.formforge/artifacts/extracted-design.json` without executing target project code.
  - `ff direction <compose|validate|diverge>` — Composes and validates `<project>/.formforge/design-direction.json` against [`design-direction.schema.json`](skills/formforge/assets/schemas/design-direction.schema.json) across 8 composable design dimensions and 7 exploration scopes, enforcing non-color structural divergence (`>= 0.35`, flagging palette-only clones with `SHALLOW_COLOR_CLONE`, exit `1`).
  - `ff tokens <generate|verify>` — Generates three-layer OKLCH color systems into W3C DTCG (`2025.10`), CSS custom properties, and Tailwind v4 `@theme` under `<project>/.formforge/generated-tokens/`, tracks project-local hue-collision advisories (`< 15 deg`) in `<project>/.formforge/history.json`, and verifies **normative WCAG 2.2 AA/AAA** contrast while reporting **APCA (`0.0.98G-4g`) strictly as advisory telemetry** (never a normative gate).
  - `ff discover <list|get|search>` — Performs offline-first BM25 lexical search across 16 v6 compositional patterns and 169 legacy catalog items with automatic `6,144`-byte artifact offloading; opt-in `--live` fetches strictly approved endpoints governed by [`source-registry.json`](skills/formforge/assets/policy/source-registry.json) (30 honestly classified sources, zero embedded credentials, `lastVerifiedAt: null` on unverified endpoints, and clean offline fallback telemetry).
  - `ff assets audit --manifest <path> --project <dir>` — Locally audits a [`visual-manifest.schema.json`](skills/formforge/assets/schemas/visual-manifest.schema.json) document with zero remote fetches and zero source mutations: header-only magic-byte inspection (`PNG`, `JPEG`, `WebP`, `AVIF`, `WOFF2`, `SVG`), extension-mismatch detection, responsive variant & crop-intention verification, decimal KB size budgets (`maxBundledFontsKb <= 400`), streaming SHA-256 duplicate detection, and deterministic license/provenance gating via [`license-policy.json`](skills/formforge/assets/policy/license-policy.json).
- **Bundled Offline-Safe Typography & Component Taxonomy:** 5 SIL OFL-1.1 WOFF2 font files (`Inter`, `Fraunces`, `JetBrains Mono`) under [`skills/formforge/assets/fonts/inventory.json`](skills/formforge/assets/fonts/inventory.json) (`105,228` bytes total, `26.31%` of the `400,000`-byte cap; license in [`SIL-OFL-1.1.txt`](skills/formforge/assets/licenses/SIL-OFL-1.1.txt)) and an 8-category interaction taxonomy in [`component-taxonomy.json`](skills/formforge/assets/catalog/component-taxonomy.json).
- **Consolidated 15-Guide Reference Architecture:** 15 crisp, non-duplicative guides under [`skills/formforge/references/INDEX.md`](skills/formforge/references/INDEX.md) keeping L1 `SKILL.md` at `33` lines / `585` estimated tokens (`<= 650`) and L2 initial reads at `1,014`–`1,399` estimated tokens (`<= 2,500`, avg `1,123`).
- **Validation, Testing & Distribution:**
  - `npm run validate` (`node tools/validate-repo.mjs`)
  - `npm run test:alpha1`, `npm run test:alpha2`, `npm run test:alpha3`, & `npm run test:alpha4`
  - `npm run build:distribution` (`node tools/build-distribution.mjs`)
  - `npm run smoke:install` (`node tools/install-smoke.mjs`)

## Command Availability Matrix

| Milestone | Status in `alpha.4` | Commands |
| --- | --- | --- |
| `v6.0.0-alpha.2` | `IMPLEMENTED` | `doctor`, `route`, `extract` |
| `v6.0.0-alpha.3` | `IMPLEMENTED` | `direction` (`compose\|validate\|diverge`), `tokens` (`generate\|verify`), `discover` (`list\|get\|search`) |
| `v6.0.0-alpha.4` | `IMPLEMENTED` | `assets` (`audit`) |
| `v6.0.0-alpha.5` | `UNAVAILABLE_IN_MILESTONE` (exit `3`) | `verify` |
| `v6.0.0-alpha.6` | `UNAVAILABLE_IN_MILESTONE` (exit `3`) | `handoff` |

## Documentation

- [Architecture](docs/architecture.md)
- [Distribution](docs/distribution.md)
- [Development](docs/development.md)
- [Skill Entrypoint (`SKILL.md`)](skills/formforge/SKILL.md)
- [References Index](skills/formforge/references/INDEX.md)
- [Changelog](CHANGELOG.md)
- [License](LICENSE) & [Third-Party Notices](skills/formforge/THIRD_PARTY_NOTICES.md)
