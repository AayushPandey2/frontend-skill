# Development Guide

## Environment Setup

Formforge v6 has **zero mandatory runtime npm dependencies** (`skills/formforge/package.json` declares `"dependencies": {}`). Run directly with Node.js `>=18.18.0`:

```bash
node skills/formforge/scripts/ff.mjs doctor --project . --json=false
```

*(Note: No `package-lock.json` is required for v6 zero-dependency CLI execution; Chromium is detected from local installs or Playwright's cache.)*

Install Chromium via Playwright if not already cached locally (`npx playwright install chromium`).

## Available Commands (`v6.0.0-rc.1`)

- `npm run validate` — validates `SKILL.md` line/token limits, schema compilation, acyclic ESM imports across 41 canonical modules, benchmark registry (`>= 22` tasks), and regression corpus (`>= 8` cases).
- `npm run test:alpha1` … `npm run test:alpha7` — per-milestone unit, integration, browser, and smoke suites.
- `npm run test:beta1` — benchmark schema, scoring, runner recovery, and real Chromium E2E tests.
- `npm run test:beta2` — security/input-boundary, failure-recovery, cross-environment/E2E, and real Chromium regression corpus suites.
- `npm run test:beta3` — CLI usability, docs command parity, simulated cold-start onboarding, pilot A–F workflows, and Vite/React + Next.js compatibility suites.
- `npm run test:beta4` — independent adversarial security, integrity, failure-injection, and real-Chromium overflow/stability acceptance tests.
- `npm run test:routing` — tests 60-case intent routing regression suite.
- `npm run build:distribution` — builds portable `dist/formforge-skill/`, `dist/formforge-skill-6.0.0-rc.1.tgz`, and SHA-256 `dist/manifest.json`.
- `npm run smoke:install` — installs the distribution tarball into an isolated temp directory and verifies SHA-256 immutability.
- `npm run benchmark -- <list|run|evaluate|compare|report|inspect>` — executes the isolated v6 benchmark suite via `tools/benchmark.mjs` / `scripts/formforge.mjs benchmark`.
- `npm run check:release-readiness` — runs `tools/release-readiness.mjs` across 6 readiness gates (honestly reporting `CONDITIONALLY READY` when platforms, multimodal visual evaluation, or external competitors remain unverified).
- `npm run studio` — starts optional local Formforge Studio UI.


## Adaptive Two-Agent Handoff CLI (`v6.0.0-alpha.7`)

```bash
# Initialize durable session (honestly reports executionMode, e.g. sequential-fallback)
node skills/formforge/scripts/ff.mjs handoff init --intent "Build marketing landing page" --project <dir>

# Record critic finding, builder response, and independent critic verification
node skills/formforge/scripts/ff.mjs handoff enqueue critic-report.json --assign builder --project <dir>
node skills/formforge/scripts/ff.mjs handoff resolve builder-response.json --actor builder --project <dir>
node skills/formforge/scripts/ff.mjs handoff resolve critic-verify.json --actor critic --project <dir>

# Evaluate convergence / plateau / regressions / budgets and save checkpoints
node skills/formforge/scripts/ff.mjs handoff evaluate cycle.json --project <dir>
node skills/formforge/scripts/ff.mjs handoff budget --project <dir>
node skills/formforge/scripts/ff.mjs handoff checkpoint --label post-round-1 --project <dir>

# Recover safely after interruption or context compaction
node skills/formforge/scripts/ff.mjs handoff resume --project <dir>

# Finalize (critic-verified only) and seal receipt, or stop cleanly
node skills/formforge/scripts/ff.mjs handoff done --actor critic --project <dir>
node skills/formforge/scripts/ff.mjs handoff seal --project <dir>
node skills/formforge/scripts/ff.mjs handoff stop --state PARTIALLY_COMPLETE --reason "Paused" --project <dir>
```

Representative `ff handoff budget --project <dir>` JSON `data` excerpt:

```json
{
  "subcommand": "budget",
  "profile": "standard-site",
  "workflowMode": "two-agent-adaptive",
  "measuredConsumption": {
    "modelInputTokens": "UNAVAILABLE",
    "modelOutputTokens": "UNAVAILABLE",
    "modelCalls": "UNAVAILABLE",
    "browserInspections": 2,
    "screenshots": 4,
    "refinementCycles": 1,
    "wallClockMs": 8420,
    "toolCalls": 9
  },
  "unavailableDimensions": ["modelInputTokens", "modelOutputTokens", "modelCalls"],
  "exhausted": false
}
```

## Benchmark Suite CLI (`v6.0.0-beta.1`)

```bash
node scripts/formforge.mjs benchmark list --competitors
node scripts/formforge.mjs benchmark run --suite --fixture-only --viewports full --refinement --competitors
node scripts/formforge.mjs benchmark run mp-saas-website --viewports standard
node scripts/formforge.mjs benchmark evaluate <project-dir> --task mkt-saas-landing
node scripts/formforge.mjs benchmark compare <run-a> <run-b>
node scripts/formforge.mjs benchmark report <run-id> --json=false
```
