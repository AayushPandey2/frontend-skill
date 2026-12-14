# Runtime Contract

Formforge executes a strict, versioned lifecycle over `<project>/.formforge/runs/<run-id>/`:

`NEW -> PLANNED -> SELECTED -> PROTOTYPED -> IMPLEMENTING -> READY_FOR_AUDIT -> AUDITING -> ACCEPTED | REJECTED | BLOCKED`

- Rejected builds may transition through `REPAIRING` up to the limit in `assets/policy/thresholds.json`.
- Policy and schema files inside the installed skill are read-only during target website runs.
- Every stage validates inputs and outputs against `assets/schemas/*.schema.json`.
- Any post-audit change to brief, Design IR, catalog, policy, source, or build artifacts invalidates the cryptographic gate seal.
