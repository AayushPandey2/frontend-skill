# Formforge Architecture (`v6.0.0-rc.1`)

## v6.0.0-beta.4 Independent Acceptance & Adversarial Hardening

`v6.0.0-beta.4` resolves 14 verified High/Medium findings (`BLK-001`–`BLK-014`) identified by two independent read-only review agents — hardening `resolveInside`/symlink loops, untrusted workspace traversal, strict `critic`-only session completion, sealed/terminal immutability, `checkpointId` traversal, `INITIALIZING` resume, `stageRatios` validation, duplicate patch targets, `exactParityRequired` enforcement, case-insensitive overflow classification (`EVALUATOR_VERSION = "1.2.0"`), HTML report XSS escaping, benchmark `--resume` config/artifact checks, `NaN`-safe scoring, and notices/docs accuracy. See [`docs/qualification-report.md`](qualification-report.md).

## v6.0.0-beta.3 DX, Pilot Examples & RC Packaging

`v6.0.0-beta.3` preserves the exact **41 canonical portable runtime modules across 10 domains** and **9 top-level CLI commands** inside `skills/formforge/`, adding:
- Subcommand `--json` pre-stripping, per-command `--help` examples, actionable `BAD_ARGS` hints, and richer human-readable output for `doctor`, `verify`, and `handoff` in `skills/formforge/scripts/ff.mjs`.
- Honest cold-start onboarding (`docs/getting-started.md`), rewritten v6 `docs/{distribution,release,migration}.md`, pilot example walkthroughs (`examples/`), and `agentskills.io` frontmatter + stray-fixture checks in `tools/{validate-repo,release-readiness}.mjs`.

## v6.0.0-beta.2 Hardening & Regression Corpus

`v6.0.0-beta.2` keeps the exact **41 canonical portable runtime modules across 10 domains** and **9 top-level CLI commands** inside `skills/formforge/`, adding:
- Secret redaction helpers (`redactSensitiveText`, `redactSensitiveData`) in `lib/core/errors.mjs`, enforced in canonical `buildErrorEnvelope()` (`lib/core/contract.mjs`), plus `--url` embedded-credential rejection in `runVerifyCommand()`. *(Legacy `lib/core/logging.mjs` is excluded from the portable bundle.)*
- `Browser.getVersion` / `browser.version()` telemetry and `process.once("exit")` orphan-browser cleanup in `lib/verify/backend.mjs`.
- Symlink-escape containment (`fs.realpathSync`), malformed URI / null-byte `400` handling, `validateRunId()` traversal guards, nested perf telemetry extraction (`EVALUATOR_VERSION = "1.1.0"`, unchanged `SCORING_VERSION = "1.0.0"`), corrupt `--resume` manifest recovery (`BENCHMARK_MANIFEST_CORRUPT`), and `compareRuns()` compatibility warnings under `benchmarks/lib/`.
- Persistent 8-case regression corpus under `benchmarks/regression-corpus/` and 6-gate release-readiness checker at `tools/release-readiness.mjs`.

## v6.0.0-beta.1 Benchmark Layer

In addition to the **41 canonical portable runtime modules across 10 domains** and **9 top-level CLI commands** inside `skills/formforge/`, `v6.0.0-beta.1` adds a cleanly isolated repository-level benchmark suite under `benchmarks/` (`schemas/`, `tasks/`, `fixtures/`, `lib/`, `baselines/`), invoked via `node scripts/formforge.mjs benchmark <subcommand>` or `npm run benchmark -- <subcommand>`. Keeping benchmarking outside `skills/formforge/` preserves zero-dependency portability, exact 9-command core compliance, and `SKILL.md <= 60` lines / `<= 650` estimated tokens.

## v6.0.0-alpha.7 Implemented Runtime

Formforge `v6.0.0-alpha.7` expands the portable, Node.js `>=18.18.0`-compatible runtime to **41 canonical modules across 10 domains** (`core`, `doctor`, `route`, `extract`, `direction`, `tokens`, `discover`, `assets`, `verify`, `handoff`) and **all 9 top-level CLI commands (including all 16 `ff handoff` subcommands)**, while maintaining the exact 15-guide progressive reference architecture, zero-dependency core execution for non-browser commands, acyclic ESM imports, and strict skill-root immutability.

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
        +--(lazy)--> lib/verify/backend.mjs          -> lib/verify/{probe-v3,a11y,fonts-cdp,perf,ruv,substance,copy-lint,sarif,contact-sheet}.mjs + handoff/protect.mjs + doctor/env-check.mjs + tokens/oklch.mjs + discover/principle-record.mjs + assets/license-gate.mjs + core/* + assets/schemas/issue.schema.json + assets/policy/quality-gates.json
        +--(lazy)--> lib/handoff/recovery.mjs        -> lib/handoff/{locks,protect,state-machine,queue,budget,controller,session}.mjs + verify/{backend,probe-v3,a11y}.mjs + core/*
        |                                               (state-machine -> queue -> budget -> controller -> session; strictly acyclic, zero legacy lib/lifecycle|review|surgery imports)
        v
skills/formforge/scripts/lib/core/     (args, contract, errors, schema, io, paths)
```

### Alpha.7 Reconnaissance & Baseline Classification (Verified Against Source)

- **Graphify Status:** Graphify MCP server and local `graphify` CLI binary were unavailable during the `alpha.7` session. Prior Graphify findings recorded in the pre-`alpha.5` takeover snapshot (commit `1362764`; archived and removed during `rc.1` cleanup) were reviewed alongside direct source inspection and `node tools/validate-repo.mjs` (`636/636` passed, 0 import cycles) and `npm run test:alpha6` (`48/48` passed including live Chromium CDP experiments, MAD=0.0 parity, Vite + Tailwind v4, cross-process `O_EXCL` locks, and rollback/crash recovery).
- **Pre-alpha.7 Capability Classification:**
  - `IMPLEMENTED_AND_VERIFIED`: `lib/core/*` (6 modules), `doctor`, `route`, `extract`, `direction`, `tokens`, `discover`, `assets`, `verify` (`--inspect`, `--experiment`, `--contact-sheet`, `--export-patch`, `--selection`, `--sarif`), and `handoff` transactional primitives (`locks.mjs`, `protect.mjs`, `apply-patch`, `recoverInterruptedTransaction`).
  - `OBSOLETE` (excluded from distribution, never imported by canonical runtime): legacy v5 `lib/lifecycle/*`, `lib/review/*`, `lib/surgery/*`.
  - `MISSING` (implemented in `alpha.7`): explicit 14-state adaptive execution state machine (`state-machine.mjs`), structured two-agent communication contracts & deduplicated issue lifecycle queue (`queue.mjs`), resource-aware stage budgets with honest `UNAVAILABLE` metrics (`budget.mjs`), adaptive convergence / plateau / execution-mode / human-control controller (`controller.mjs`), durable `.formforge/handoff/` session state & 9-step context recovery + task-specific context packages (`session.mjs`), and CLI wiring for all 15 remaining `ff handoff` subcommands.

### Canonical Runtime Modules (41 Modules Across 10 Domains)

1. **CLI Entrypoints ([`scripts/formforge.mjs`](../scripts/formforge.mjs), [`skills/formforge/scripts/ff.mjs`](../skills/formforge/scripts/ff.mjs)):** `CLI_VERSION: "6.0.0-rc.1"`, Envelope `v1.1.0`, zero import-time writes, `--json` default `true` (`--json=false` human output).
2. **Core (`lib/core/` — 6 modules):** `paths`, `io`, `contract`, `args`, `schema`, `errors`.
3. **Alpha.2 (`lib/doctor/`, `lib/route/`, `lib/extract/` — 4 modules):** `env-check`, `project-inspector`, `classifier`, `design-doc`.
4. **Alpha.3 (`lib/direction/`, `lib/tokens/`, `lib/discover/` — 10 modules):** `diverger`, `composer`, `oklch`, `contrast`, `typography`, `history`, `dtcg`, `local-bm25`, `live-fetch`, `principle-record`.
5. **Alpha.4 (`lib/assets/` — 3 modules):** `magic-bytes`, `license-gate`, `media-audit`.
6. **Alpha.5 & Alpha.6 (`lib/verify/` — 10 modules):** `backend`, `probe-v3`, `a11y`, `fonts-cdp`, `perf`, `ruv`, `substance`, `copy-lint`, `sarif`, `contact-sheet`.
7. **Alpha.6 & Alpha.7 (`lib/handoff/` — 8 modules):**
   - `locks.mjs`: sorted `O_EXCL` locks, PID/TTL liveness (`ACTIVE`, `CONFIRMED_ABANDONED`, `EXPIRED_UNCERTAIN`, `MISSING`), owner-safe release.
   - `protect.mjs`: 5-class static patchability, target protection, CSS safety/policy checks, `exportPatchProposal`, `validatePatchProposal`.
   - `state-machine.mjs`: 14 explicit execution states, validated transition matrix, terminal state protection, non-mutating `transitionExecutionState`.
   - `queue.mjs`: compatible extension of `issue.schema.json`, strict Critic Report / Builder Response / Critic Verification validation, fingerprint & ID deduplication, reopen detection, strict Builder/Critic role boundary (`ROLE_VIOLATION_SELF_CERTIFICATION`).
   - `budget.mjs`: scope-based workflow routing (`direct-focused` vs `two-agent-adaptive`), 8 budget dimensions (unmeasured provider token/call dimensions explicitly `"UNAVAILABLE"`), stage reservations & safe reallocation, hard-limit enforcement, auditable resource summary.
   - `controller.mjs`: honest `detectExecutionMode` (`native-concurrent`, `native-sequential`, `sequential-fallback`, `simulated-test`), configurable multi-cycle `detectPlateau` with critical-fix exemption, 7 decision outcomes (`CONTINUE`, `CONVERGED`, `DIMINISHING_RETURNS`, `BUDGET_EXHAUSTED`, `REGRESSION_DETECTED`, `BLOCKED`, `NEEDS_HUMAN_DECISION`), and 7 human-intervention triggers.
   - `session.mjs`: durable `.formforge/handoff/` persistence (`session.json`, `checkpoints/<cpId>.json`, `seal.json`), secret sanitization, git/file-hash workspace snapshots, 9-step safe recovery (handling corrupt state, incompatible schema, missing files, stale/active/uncertain locks, git HEAD drift, external user edits, incomplete transactions, already-applied patches, missing/stale/interrupted browser evidence), compact Builder/Critic context reconstruction, critic-verified completion, and SHA-256 sealing.
   - `recovery.mjs`: `applyPatchTransaction`, `recoverInterruptedTransaction`, and `runHandoffCommand` implementing all 16 `ff handoff` subcommands.
8. **Schemas & Policies:**
   - Added [`execution-state.schema.json`](../skills/formforge/assets/schemas/execution-state.schema.json) and [`handoff-message.schema.json`](../skills/formforge/assets/schemas/handoff-message.schema.json).
   - Compatibly extended [`issue.schema.json`](../skills/formforge/assets/schemas/issue.schema.json) with visual/design categories and optional critic lifecycle fields.
   - Updated [`quality-gates.json`](../skills/formforge/assets/policy/quality-gates.json) (`6.0.0-alpha.7`) with `adaptiveExecution` plateau defaults, stage reservation ratios, and per-profile budgets.
9. **Progressive Reference Architecture (`skills/formforge/references/`):**
   - `SKILL.md` (`<= 60` lines / `<= 650` est. tokens) + exact 15 canonical guides (`L2 <= 2,500` est. tokens).

## Retained Legacy Files

Legacy v5 directories (e.g. `lib/lifecycle/`, `lib/review/`, `lib/surgery/`, `hook.mjs`) remain excluded from the portable tarball via `tools/build-distribution.mjs` and are never imported by the canonical `v6.0.0-rc.1` runtime.
