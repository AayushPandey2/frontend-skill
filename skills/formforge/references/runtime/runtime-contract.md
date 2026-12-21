# Runtime Contract (`v6.0.0-rc.1`)

Formforge is a portable, zero-dependency Node.js (`>=18.18.0`) CLI and skill bundle rooted at `skills/formforge/`.

## Envelope v1.1.0 & Output Modes

- Default CLI stdout output (`--json`, default `true`) is **always exactly one valid JSON object** matching `assets/schemas/tool-envelope.schema.json` (`schemaVersion: "1.1.0"`).
- Pass `--json=false` for human-readable terminal output.
- Large payloads (`> 4096` UTF-8 bytes default; `> 6144` for `verify`/`discover`) automatically offload to `<project>/.formforge/artifacts/` with `offloaded: true` and `artifactPath` set.

## Exit Codes

- `0` — Success (`ok: true`), including `doctor` completing when optional browser/media providers are absent.
- `1` — Check, state-machine, contract, or verification failure (`ok: false`), e.g. `SHALLOW_COLOR_CLONE`, `INVALID_STATE_TRANSITION`, `ROLE_VIOLATION_SELF_CERTIFICATION`, WCAG failure, or mandatory `assets audit` failure.
- `2` — Bad CLI arguments, unknown command/subcommand, invalid manifest schema, or invalid `--project` path (`BAD_ARGS`).
- `3` — Blocked: missing/corrupt session state, incompatible schema version, lock contention, active/uncertain locks, workspace drift requiring confirmation, mandatory runtime prerequisite failure, skill immutability violation (`SKILL_IMMUTABILITY_VIOLATION`), symlink escape (`PATH_OUTSIDE_PROJECT`), or protected existing file (`EXISTING_FILE_PROTECTED`).
- `4` — Unexpected internal error (`INTERNAL_ERROR`).

## Milestone Command Availability (`v6.0.0-rc.1`)

All 9 top-level commands are `IMPLEMENTED`:
- `doctor`, `route`, `extract`, `direction` (`compose|validate|diverge`), `tokens` (`generate|verify`), `discover` (`list|get|search`), `assets` (`audit`), `verify` (`--inspect`, `--experiment`, `--contact-sheet`, `--export-patch`, `--sarif`).
- `handoff` (`16` subcommands): `init`, `status`, `checkpoint`, `resume`, `enqueue`, `resolve`, `evaluate`, `budget`, `stop`, `done`, `seal`, `apply-patch`, `lock`, `unlock`, `protect`, `rollback`.

## Durable Execution State, Recovery & Skill Immutability

- Adaptive two-agent sessions persist under `<project>/.formforge/handoff/` (`session.json`, `checkpoints/<cpId>.json`, `seal.json`) validated against `assets/schemas/execution-state.schema.json`.
- `ff handoff resume` runs 9-step recovery: load & validate schema/version, check referenced files, check Git HEAD & working-tree drift, clean only `CONFIRMED_ABANDONED` locks (preserving `ACTIVE`/`EXPIRED_UNCERTAIN`), inspect incomplete transactions, skip already-applied pending patches (matching `expectedOutputSha256`), evaluate browser evidence freshness, and transition cleanly through `RECOVERY`.
- Every session command honestly reports `executionMode` (`native-concurrent`, `native-sequential`, `sequential-fallback`, or `simulated-test`) and never claims concurrent execution without verified host capabilities.
- `ff handoff apply-patch` enforces sorted `O_EXCL` locks, `baseRevisionSha256` pinning, `.formforge/checkpoints/`, atomic writes, fresh browser parity, and conflict-aware rollback.
- The installed `skills/formforge/` directory is strictly **read-only**. All runtime artifacts, sessions, checkpoints, locks, and evidence MUST be written under `<project>/.formforge/`.
