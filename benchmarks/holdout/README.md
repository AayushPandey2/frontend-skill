# External Unseen Holdout Intake (`benchmarks/holdout/`)

This directory is **gitignored** (except for this `README.md`) so unseen external evaluation briefs are **never** committed to the repository before blind evaluation.

- **Committed Disclosed Briefs:** [`benchmarks/briefs/development/`](../briefs/development/) (`D01..D12`, `R01..R02`) and [`benchmarks/briefs/disclosed/`](../briefs/disclosed/) (`H01..H04`, labeled `DISCLOSED_EVALUATION`).
- **Unseen Holdout Intake:** Place new unseen briefs (`.md` or `.json`) here locally, export a blinded comparison packet via `node skills/formforge/scripts/formforge.mjs eval-pack export --briefs benchmarks/holdout --strict-unseen ...`, collect Ed25519-signed judgments from external reviewers, and import them per [`docs/evaluation-protocol.md`](../../docs/evaluation-protocol.md).
