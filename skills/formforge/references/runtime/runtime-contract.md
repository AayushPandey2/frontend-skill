# Runtime Contract (`v6.0.0-alpha.4`)

Formforge is a portable, zero-dependency Node.js (`>=18.18.0`) CLI and skill bundle rooted at `skills/formforge/`.

## Envelope v1.1.0 & Output Modes

- Default CLI stdout output (`--json`, default `true`) is **always exactly one valid JSON object** matching `assets/schemas/tool-envelope.schema.json` (`schemaVersion: "1.1.0"`).
- Pass `--json=false` for human-readable terminal output.
- Large payloads (`> 4096` UTF-8 bytes default; `> 6144` for `verify`/`discover`) automatically offload to `<project>/.formforge/artifacts/` with `offloaded: true` and `artifactPath` set.

## Exit Codes

- `0` — Success (`ok: true`), including `doctor` completing when optional browser/media providers are absent.
- `1` — Check or verification failure (`ok: false`), e.g. `SHALLOW_COLOR_CLONE`, WCAG token failure, or mandatory `assets audit` failure.
- `2` — Bad CLI arguments, unknown command/subcommand, invalid manifest schema, or invalid `--project` path (`BAD_ARGS`).
- `3` — Blocked: unavailable milestone command (`UNAVAILABLE_IN_MILESTONE`), mandatory runtime prerequisite failure, skill immutability violation (`SKILL_IMMUTABILITY_VIOLATION`), symlink/path boundary escape (`PATH_OUTSIDE_PROJECT`), or protected existing file (`EXISTING_FILE_PROTECTED`).
- `4` — Unexpected internal error (`INTERNAL_ERROR`).

## Milestone Command Availability (`v6.0.0-alpha.4`)

- **Implemented (`IMPLEMENTED`, 7):** `doctor`, `route`, `extract`, `direction` (`compose|validate|diverge`), `tokens` (`generate|verify`), `discover` (`list|get|search`), `assets` (`audit`).
- **Planned (`UNAVAILABLE_IN_MILESTONE`, exit `3`, `NOT_IMPLEMENTED_IN_MILESTONE`, 2):** `verify` (`v6.0.0-alpha.5`); `handoff` (`v6.0.0-alpha.6`).

## Skill Immutability & Portability

- The installed `skills/formforge/` directory is strictly **read-only**. All generated docs, manifests, tokens, caches, and artifacts MUST be written inside `<project>/.formforge/` or an explicit validated `--out` path inside `--project`.
- Static inspection (`route`, `extract`), offline discovery (`discover` without `--live`), and local asset auditing (`assets audit`) NEVER execute untrusted project code, NEVER make remote downloads, and NEVER require repository-root dev directories (`tools/`, `studio/`, `tests/`).
