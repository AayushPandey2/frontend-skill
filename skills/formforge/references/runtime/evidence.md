# Evidence Contract

Acceptance requires verifiable runtime evidence stored under `<project>/.formforge/runs/<run-id>/evidence/`:

- Store screenshots, traces, and snapshots under unique `<route-id>/<viewport>/<state>/<test-id>/` paths so runs never overwrite earlier traces.
- Every finding emitted by an inspector in `scripts/lib/audit/` must link to existing evidence files and SHA-256 digests.
- Eligible reference coverage requires matching source and adapted hashes, visible reachable DOM, and passing interaction behavior.
- Empty assertion lists, missing browser binaries, or missing required files fail closed as `BLOCKED` or `FAIL`.
