# Getting Started with Formforge (`v6.0.0-rc.1`)

A concise cold-start guide for developers who have not worked on Formforge before.

## 1. Prerequisites

- **Node.js `>=18.18.0`** (verified in CI/local runs on Linux `x64` with Node `v26.15.1`; Node `18.18.x`, `20.x`, `22.x`, macOS, and Windows are currently `UNVERIFIED`).
- **Zero mandatory npm dependencies** inside `skills/formforge/` (`dependencies: {}`).
- **Optional Chromium / Chrome binary** for live browser verification (`ff verify --url ...`). Without a browser, `ff doctor`, `ff route`, `ff extract`, `ff direction`, `ff tokens`, `ff discover`, `ff assets`, `ff verify --static-only`, and `ff handoff` all run cleanly.

## 2. Installation

### Option A — Portable Skill Tarball (Recommended for Agents & External Projects)

```bash
tar -xzf formforge-skill-6.0.0-rc.1.tgz
node formforge-skill/scripts/ff.mjs --version
node formforge-skill/scripts/ff.mjs doctor --project . --json=false
```

### Option B — Repository Clone

```bash
git clone --depth 1 https://github.com/aayushpandey2/frontend-skill.git
cd frontend-skill
node skills/formforge/scripts/ff.mjs doctor --project . --json=false
```

## 3. Optional Browser Setup

Formforge auto-detects Chromium from `CHROME_PATH`, standard OS paths, or Playwright's cache. If `ff doctor` reports `Browser: NOT_FOUND`:

```bash
npx playwright install chromium
# or point directly at an existing Chrome/Chromium binary:
export CHROME_PATH=/path/to/chrome
```

## 4. First Run Workflow

All 9 commands emit Envelope `v1.1.0` JSON by default. Pass `--json=false` for concise human-readable output, or `--help` on any command for usage and examples.

```bash
# 1. Check environment, browser, optional peers, and skill integrity
ff doctor --project . --json=false

# 2. Classify intent, scope, budget, and progressive reference reads
ff route --intent "Build a B2B SaaS landing page" --project . --json=false

# 3. (Existing projects) Statically extract framework, tokens, and components
ff extract --project . --json=false

# 4. Generate OKLCH / DTCG / CSS / Tailwind v4 tokens
ff tokens generate --seed "#165c42" --project . --format all --json=false

# 5. Search offline-first design patterns (zero network calls without --live)
ff discover search --query "pricing" --project . --json=false

# 6. Verify static sources (no browser required) or a running dev server
ff verify --static-only --project . --json=false
ff verify --url http://127.0.0.1:4173 --project . --full-matrix --sarif --json=false
```

## 5. Adaptive Handoff, Safe Patching & Recovery

```bash
# Start a tracked two-agent session (honestly reports executionMode)
ff handoff init --intent "Redesign hero typography" --project . --json=false

# Inspect current state, open/resolved issues, scoped files, and next action
ff handoff status --project . --json=false

# Save a durable checkpoint before significant changes
ff handoff checkpoint --label before-hero-patch --project . --json=false

# Apply a scoped CSS/token patch with pre-hash verification & rollback protection
ff handoff apply-patch patch-proposal.json --project . --json=false

# Resume after interruption or roll back a transaction
ff handoff resume --project . --json=false
ff handoff rollback <txId> --project . --json=false
```

## 6. Configuration & Environment Variables

| Variable / File | Purpose |
| --- | --- |
| `CHROME_PATH` | Explicit Chrome/Chromium executable path for `live-cdp` verification. |
| `FORMFORGE_HOST_CAPABILITIES` | Optional JSON object declaring host subagent capabilities (`nativeSubagents`, `independentContexts`, `concurrentExecution`). Defaults to `UNKNOWN` (`sequential-fallback`). |
| `<project>/.formforge/` | Runtime workspace storing artifacts, tokens, extracted docs, checkpoints, and locks. **Skill files under `skills/formforge/` are never modified.** |

## 7. Troubleshooting

| Symptom | Cause | Action |
| --- | --- | --- |
| `Browser: NOT_FOUND` in `ff doctor` | No Chromium/Chrome detected | Set `CHROME_PATH` or run `npx playwright install chromium`, or use `ff verify --static-only`. |
| `[BAD_ARGS] Missing <cmd> subcommand` | Subcommand omitted | Run `ff <cmd> --help --json=false` to view valid subcommands and examples. |
| `[MISSING_SESSION]` | `ff handoff status/resume` called before `init` | Run `ff handoff init --intent "..." --project .`. |
| `[STALE_SOURCE_CONFLICT]` | Target file changed after patch proposal was generated | Re-run `ff verify --experiment ... --export-patch <id>` against the current file. |
| `[STATE_CORRUPT]` / `[BENCHMARK_MANIFEST_CORRUPT]` | Interrupted or invalid JSON manifest | Inspect or remove the corrupt JSON file under `.formforge/`, or start a fresh session/run ID. |
| `URL passed to --url must not contain embedded credentials` | `--url` included `user:pass@` | Strip credentials from the URL; Formforge blocks and redacts embedded credentials. |

## Next Steps

- Explore [`examples/README.md`](../examples/README.md) for pilot walkthroughs (greenfield marketing, Vite + React redesign, multi-page SaaS, interactive dashboard).
- See [`README.md`](../README.md) for the full 9-command reference and verified vs unverified compatibility matrix.
