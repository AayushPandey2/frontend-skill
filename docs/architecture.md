# Formforge Architecture (`v6.0.0-alpha.4`)

## v6.0.0-alpha.4 Implemented Runtime

Formforge `v6.0.0-alpha.4` expands the zero-dependency, Node.js `>=18.18.0`-compatible runtime to **22 canonical modules across 8 domains** (`core`, `doctor`, `route`, `extract`, `direction`, `tokens`, `discover`, `assets`) and **7 implemented CLI commands**, while maintaining the exact 15-guide progressive reference architecture and strict skill-root immutability.

### Layer Boundaries & Dependency Graph

```text
scripts/formforge.mjs                  (root workspace forwarder)
        |
        v
skills/formforge/scripts/ff.mjs        (portable zero-dependency CLI dispatcher)
        |
        +--(lazy)--> lib/doctor/env-check.mjs        -> core/* + assets/policy/providers.json
        +--(lazy)--> lib/route/classifier.mjs        -> lib/route/project-inspector.mjs + core/* + assets/policy/routing.json
        +--(lazy)--> lib/extract/design-doc.mjs      -> core/*
        +--(lazy)--> lib/direction/composer.mjs      -> lib/direction/diverger.mjs + core/* + assets/schemas/design-direction.schema.json
        +--(lazy)--> lib/tokens/dtcg.mjs             -> lib/tokens/{oklch,contrast,typography,history}.mjs + core/*
        +--(lazy)--> lib/discover/live-fetch.mjs     -> lib/discover/{local-bm25,principle-record}.mjs + core/* + assets/policy/source-registry.json
        +--(lazy)--> lib/assets/media-audit.mjs      -> lib/assets/{magic-bytes,license-gate}.mjs + core/* + assets/schemas/visual-manifest.schema.json + assets/policy/license-policy.json
        |
        v
skills/formforge/scripts/lib/core/     (args, contract, schema, io, paths)
```

1. **CLI Entrypoints ([`scripts/formforge.mjs`](../scripts/formforge.mjs), [`skills/formforge/scripts/ff.mjs`](../skills/formforge/scripts/ff.mjs)):**
   - Exposes `CLI_VERSION` (`6.0.0-alpha.4`), `COMMAND_AVAILABILITY`, `COMMAND_REGISTRY` (7 `IMPLEMENTED`, 2 `UNAVAILABLE_IN_MILESTONE`), and `runCli(argv, ioStreams)`.
   - Importing `ff.mjs` performs zero filesystem writes and never auto-executes `runCli()`; direct execution is guarded via `fs.realpathSync`.
   - Default stdout output (`--json`, default `true`) is always a single JSON object validated against [`tool-envelope.schema.json`](../skills/formforge/assets/schemas/tool-envelope.schema.json) (`schemaVersion: "1.1.0"`). `--json=false` emits human-readable output for all 7 implemented commands.
2. **Core Modules (`skills/formforge/scripts/lib/core/` — 5 modules):**
   - [`paths.mjs`](../skills/formforge/scripts/lib/core/paths.mjs), [`io.mjs`](../skills/formforge/scripts/lib/core/io.mjs), [`contract.mjs`](../skills/formforge/scripts/lib/core/contract.mjs), [`args.mjs`](../skills/formforge/scripts/lib/core/args.mjs), [`schema.mjs`](../skills/formforge/scripts/lib/core/schema.mjs) enforcing skill immutability (`SKILL_IMMUTABILITY_VIOLATION`, exit `3`), atomic writes, constrained zero-dependency JSON Schema validation, and automatic UTF-8 byte-threshold artifact offloading (`4,096` bytes default; `6,144` bytes for `verify`/`discover`).
3. **Alpha.2 Domain Modules (4 modules):**
   - `lib/doctor/env-check.mjs` (extended in `alpha.4` with `detectOptionalMediaProviders()` for `sharp`, `cwebp`, `avifenc`, `vite-imagetools`, `next/image`, `astro:assets`, `ffmpeg`, and `fonttools` with honest Node.js runtime compatibility and zero package execution or auto-install), `lib/route/project-inspector.mjs`, `lib/route/classifier.mjs` (surfacing `ff assets audit` for build/redesign/audit workflows), and `lib/extract/design-doc.mjs`.
4. **Alpha.3 Domain Modules (10 modules):**
   - **Creative Direction (`lib/direction/{composer,diverger}.mjs` + [`design-direction.schema.json`](../skills/formforge/assets/schemas/design-direction.schema.json)):** Composes and validates Brand Spine, 8 design dimensions, 7 exploration scopes, route/section overrides, protected brand colors, motion-prohibition conflicts, and non-color structural divergence (`>= 0.35`; `SHALLOW_COLOR_CLONE` exit `1`). Writes `<project>/.formforge/design-direction.json`.
   - **Color Science & Tokens (`lib/tokens/{oklch,contrast,typography,history,dtcg}.mjs`):** Pure-ESM sRGB/OKLab/OKLCH conversion and gamut mapping, three-layer token generation (`tokens.dtcg.json` W3C DTCG `2025.10`, `tokens.css`, `tokens.tailwind.css`), typography strategy/license validation, `<project>/.formforge/history.json` hue-collision advisories (`< 15 deg`), **normative WCAG 2.2 AA/AAA** contrast gating, and **advisory-only APCA (`0.0.98G-4g`)** reporting.
   - **Dynamic Discovery (`lib/discover/{local-bm25,live-fetch,principle-record}.mjs` + [`source-registry.json`](../skills/formforge/assets/policy/source-registry.json) + [`design-principle.schema.json`](../skills/formforge/assets/schemas/design-principle.schema.json)):** Offline-first BM25 lexical search over 16 v6 compositional patterns (`assets/catalog/patterns/`) + 169 legacy catalog items, project-first context enrichment, structured principle utilization records, and opt-in `--live` bounded fetching over 30 honestly classified sources with per-source degradation telemetry and `<project>/.formforge/cache/discovery/` caching.
5. **Alpha.4 Visual Asset, Component Taxonomy & Typography Modules (3 modules + bundled assets):**
   - **Media Inspection & Auditing (`lib/assets/{magic-bytes,license-gate,media-audit}.mjs` + [`visual-manifest.schema.json`](../skills/formforge/assets/schemas/visual-manifest.schema.json) + [`license-policy.json`](../skills/formforge/assets/policy/license-policy.json)):** Pure-ESM header-only magic-byte inspection (`PNG`, `JPEG` with EXIF orientation, `WebP` VP8/VP8L/VP8X, `AVIF` primary-item `ispe`, `WOFF2`, and static `SVG` active-content checks), deterministic license/provenance evaluation (blocking Fontshare bundling, `undraw.co` redistribution, `hover.dev` code reuse, and unattributed `CC-BY`), responsive variant & crop-intention checks, streaming SHA-256 deduplication, and project-boundary symlink protection (exit `3`).
   - **Component Taxonomy & Bundled Fonts:** 8-category interaction taxonomy in [`component-taxonomy.json`](../skills/formforge/assets/catalog/component-taxonomy.json) plus 5 bundled SIL OFL-1.1 WOFF2 fonts under [`assets/fonts/inventory.json`](../skills/formforge/assets/fonts/inventory.json) (`105,228` bytes total `<= 400,000` bytes; license text in [`SIL-OFL-1.1.txt`](../skills/formforge/assets/licenses/SIL-OFL-1.1.txt); notices synced in [`THIRD_PARTY_NOTICES.md`](../skills/formforge/THIRD_PARTY_NOTICES.md)).
6. **Progressive Reference Architecture & Context Metrics (`skills/formforge/references/`):**
   - [`SKILL.md`](../skills/formforge/SKILL.md) (`33` lines, `585` estimated tokens; limit `<= 60` lines / `<= 650` tokens) directs agents to run `ff route` first and read only the exact returned `initialReads` from the 15 canonical guides indexed in [`references/INDEX.md`](../skills/formforge/references/INDEX.md).
   - Across all 10 benchmark tasks, L2 initial reads stay between `1,014` and `1,399` estimated tokens (avg `1,123`, well under the `2,500`-token ceiling), and large `assets audit` / `discover` payloads offload automatically above their configured thresholds.

## Planned v6 Domain Modules & Legacy Compatibility

In `v6.0.0-alpha.4`, 7 commands (`doctor`, `route`, `extract`, `direction`, `tokens`, `discover`, `assets`) are `IMPLEMENTED` and 2 remain `UNAVAILABLE_IN_MILESTONE` (exit `3`, `NOT_IMPLEMENTED_IN_MILESTONE`):

- **`v6.0.0-alpha.5`:** `verify` (optional `playwright-core` and `axe-core` browser audit pipeline)
- **`v6.0.0-alpha.6`:** `handoff`

Retained v5 runtime modules and local Studio (`studio/`, including `studio/src/gallery/gallery.html`) remain intact for compatibility until their respective alpha milestones complete.
