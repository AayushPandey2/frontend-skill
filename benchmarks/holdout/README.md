# External Unseen Holdout Intake (`benchmarks/holdout/`)

This directory is **gitignored** (except for this `README.md`) so unseen external evaluation briefs are **never** committed to the repository before blind evaluation.

- **Committed Disclosed Briefs:** [`benchmarks/briefs/development/`](../briefs/development/) (`D01..D12`, `R01..R02`) and [`benchmarks/briefs/disclosed/`](../briefs/disclosed/) (`H01..H04`, labeled `DISCLOSED_EVALUATION`).
- **Unseen Holdout Intake:** Place new unseen briefs (`.md` or `.json`) here locally and run the isolated benchmark suite via `node scripts/formforge.mjs benchmark ...` (see [`benchmarks/protocol.md`](../protocol.md)).
