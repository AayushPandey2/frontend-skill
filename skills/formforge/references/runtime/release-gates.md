# Release Gates

Gate evaluation binds input, policy, catalog, source, build, report, and review digests into `gate.json`.

- CLI exit codes: `0` accepted or success, `1` validation or mandatory rule failure, `2` bad arguments or configuration, `3` blocked capability or missing required evidence, `4` internal error.
- `NOT_APPLICABLE` requires a closed applicability predicate or explicit inspector reason; it never counts as `PASS`.
- Independent review is required for full build acceptance per `assets/policy/thresholds.json` and `assets/policy/rubric.json`.
- Provider hooks delegate directly to the same gate logic and report actual host enforcement capabilities truthfully.
