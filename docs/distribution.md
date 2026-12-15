# Distribution, Repository Size Audit, & Sandbox Compatibility

## 1. Git History Bloat Audit

Although the working checkout is `18 MiB` and the portable runtime under [`skills/formforge/`](../skills/formforge/SKILL.md) is `12 MiB`, the full `.git` history is `167 MiB` (`156.14 MiB` packfile + `9.16 MiB` loose objects across `7,706` packed and `2,273` loose objects).

Historical blob breakdown measured via `git rev-list --objects --all`:

| Historical Path Prefix | Total Blob Size | Blob Count | Notes |
| :--- | ---: | ---: | :--- |
| `evals/` | `124.81 MiB` | `269` | Deleted legacy `.tar.gz` site evaluation archives (largest single blob: `5.05 MiB`) |
| `evolution/` | `16.51 MiB` | `190` | Deleted V4 evolution snapshots |
| `references/` | `8.95 MiB` | `1,282` | Pre-consolidation reference tree |
| `benchmarks/` | `7.62 MiB` | `190` | Benchmark manifests and reports |
| `skills/` | `6.14 MiB` | `3,082` | Canonical skill files and history |
| `research/` | `5.74 MiB` | `51` | Migration inventories and experiments |
| `audit-runs/` | `4.36 MiB` | `78` | Legacy run outputs |
| `builds/` | `2.27 MiB` | `20` | Legacy build outputs |

---

## 2. Release & Distribution Plan

1. **Shallow Clone (Contributors / CI):**
   ```bash
   git clone --depth 1 https://github.com/aayushpandey2/frontend-skill.git
   ```
2. **Standalone Release Tarball (`dist/formforge-skill-5.0.0.tgz`):**
   `npm run build:distribution` packages only `skills/formforge/` (`1,191` files, excluding `.git`, `node_modules`, and dev directories) into `dist/formforge-skill-5.0.0.tgz` (`389,110` bytes / `380 KiB`) with a SHA-256 `dist/manifest.json` for GitHub Releases or standalone agent installs:
   ```bash
   tar -xzf formforge-skill-5.0.0.tgz
   npm ci --prefix formforge-skill --ignore-scripts --no-audit --no-fund
   npx --prefix formforge-skill playwright install chromium
   ```
3. **Optional Standalone npm Package (`@formforge/skill`):**
   [`skills/formforge/package.json`](../skills/formforge/package.json) declares `formforge` as a binary entrypoint (`./scripts/formforge.mjs`) and the 5 runtime dependencies (`ajv`, `ajv-formats`, `axe-core`, `playwright`, `postcss`), enabling standalone publishing (`npm publish` from `skills/formforge/` or `dist/formforge-skill/`) without shipping repository history.
4. **Optional Git History Rewrite (Maintainer Decision):**
   If rewriting public git history is acceptable, maintainers can strip the deleted historical archive directories (~`148 MiB` across `evals/`, `evolution/`, `audit-runs/`, `builds/`) with `git-filter-repo`:
   ```bash
   git filter-repo --invert-paths --path evals --path evolution --path audit-runs --path builds
   ```
   > Rewriting history changes all commit SHAs, breaks existing forks/clones, and requires a coordinated force-push. Prefer distributing `formforge-skill-5.0.0.tgz` and shallow clones (`--depth 1`) unless a clean history break is explicitly planned.

---

## 3. Measured Cold Install & Footprint

Measured in a clean temporary directory from `dist/formforge-skill-5.0.0.tgz` (Node `>= 22.0.0`, `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1` for timing dependency install):

- **Tarball size:** `389,110` bytes (`380 KiB`)
- **Tarball extraction (`tar -xzf`):** `43 ms` (`5,504 KiB` / `5.4 MiB` extracted source)
- **Dependency install (`npm ci --ignore-scripts --no-audit --no-fund`):** `955 ms` (`26,264 KiB` / `25.6 MiB` `node_modules/` across `ajv`, `ajv-formats`, `axe-core`, `playwright`, `postcss`)
- **Total on-disk footprint (excluding browser binary):** `31,768 KiB` (`31.0 MiB`)
- **Browser requirement:** Local Playwright Chromium is required for rendered browser auditing (`npx --prefix skills/formforge playwright install chromium`, typically ~`150–300 MiB` depending on platform).

---

## 4. Hosted-Agent Sandbox Compatibility Matrix

| Capability / Command | Node `>= 22` + Local Chromium | Restricted Sandbox (Node `>= 22`, No Chromium / No Network) |
| :--- | :--- | :--- |
| `doctor`, `route`, `status` | `OK` (exit `0`) | `OK` (exit `0`; `chromium.available: false`) |
| `catalog list/get/index/validate/test/export` | `OK` (exit `0`) | `OK` (exit `0`) |
| `extract-design`, `critique`, `detect --sarif` | `OK` (exit `0` / `1` on defects) | `OK` (exit `0` / `1` on defects) |
| `init`, `plan`, `select`, `export tokens`, `refine`, `repair`, `learn`, `experiment ablate` | `OK` (exit `0`) | `OK` (exit `0`) |
| `compile` (`vanilla` or default `sidecar-bundle`) | `OK` (exit `0`) | `OK` (exit `0`) |
| `compile --native-build` (`react`, `next`, `vue`, `svelte`, `astro`) | `OK` if framework CLI in `node_modules/.bin`, else `BLOCKED` (exit `3`) | `OK` if framework CLI in `node_modules/.bin`, else `BLOCKED` (exit `3`) |
| `audit`, `prototype`, `eval-pack export` | `OK` (or exit `3` if review missing) | Fails closed with `BLOCKED` (exit `3`) |
| `eval-pack sign`, `eval-pack import` | `OK` (exit `0`) | `OK` (exit `0`) |
| `gate` (without prior audit evidence) | Fails closed with `BLOCKED` (exit `3`) | Fails closed with `BLOCKED` (exit `3`) |
