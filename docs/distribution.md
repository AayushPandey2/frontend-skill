# Distribution & Sandbox Compatibility (`v6.0.0-rc.1`)

## 1. Portable Distribution Bundle

Formforge ships the portable, zero-dependency skill under [`skills/formforge/`](../skills/formforge/) with **41 canonical ESM modules across 10 domains**, **9 top-level CLI commands**, and **zero runtime npm dependencies** (`dependencies: {}`).

Build the standalone distribution bundle, tarball, and SHA-256 manifest:

```bash
npm run build:distribution
```

Outputs under `dist/`:
- `dist/formforge-skill/` — clean portable copy (excludes `.git`, `node_modules`, tests, and dev directories)
- `dist/formforge-skill-6.0.0-rc.1.tgz` — standalone release archive
- `dist/manifest.json` — SHA-256 file inventory and `schemaVersion: "6.0.0-rc.1"`

Verify clean-room installation and skill immutability:

```bash
npm run smoke:install
```

## 2. Cold Install (Zero Runtime Dependencies)

```bash
tar -xzf formforge-skill-6.0.0-rc.1.tgz
node formforge-skill/scripts/ff.mjs --version
node formforge-skill/scripts/ff.mjs doctor --project . --json=false
```

No `npm install` is required inside `formforge-skill/`. Optional peer packages (`playwright-core`, `axe-core`) are declared in `peerDependenciesMeta` as optional and are never auto-installed.

## 3. Sandbox Compatibility Matrix

| Command / Mode | Node `>=18.18.0` + Local Chromium (`live-cdp`) | Restricted Sandbox (No Chromium / No Network) |
| --- | --- | --- |
| `doctor`, `route`, `extract` | `OK` (exit `0`) | `OK` (exit `0`; `browser.status: NOT_FOUND`) |
| `direction <compose\|validate\|diverge>` | `OK` (exit `0` / `1` on clone) | `OK` (exit `0` / `1` on clone) |
| `tokens <generate\|verify>` | `OK` (exit `0` / `1` on contrast fail) | `OK` (exit `0` / `1` on contrast fail) |
| `discover <list\|get\|search>` (offline) | `OK` (exit `0`) | `OK` (exit `0`) |
| `discover search --live` | `OK` (approved HTTPS registry only) | Degrades cleanly to offline cache/local catalog |
| `assets audit` | `OK` (exit `0` / `1` on budget/license fail) | `OK` (exit `0` / `1` on budget/license fail) |
| `verify --static-only [--sarif]` | `OK` (exit `0` / `1`) | `OK` (exit `0` / `1`) |
| `verify --url` / `--dir` / `--experiment` | `OK` (`live-cdp` / `degraded-file-url`) | Fails closed with `ENVIRONMENT_BLOCKED` (exit `3`) |
| `handoff` (all 16 subcommands) | `OK` (static hash + browser verification) | `OK` (browser verification reports `BLOCKED` honestly) |

## 4. Compatibility Verification Status

- **Verified:** Linux (`x64`), Node.js `v26.15.1`, Chromium `Chrome/160.0.8195.19` (`live-cdp`), zero optional deps.
- **Unverified:** macOS (`darwin/arm64`, `darwin/x64`), Windows (`win32/x64`), and Node.js `18.18.x` / `20.x` / `22.x`.
