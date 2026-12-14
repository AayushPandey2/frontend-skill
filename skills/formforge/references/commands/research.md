# Research Workflow

## TRIGGER ALARM
Stop and quarantine any asset whose license or redistribution rights remain unverified.

## USE THIS WHEN
Use for `/formforge research` when catalog candidates fail fit filters or when external visual mechanisms are needed.

## DO NOT USE THIS WHEN
Do not use to bypass paywalls, auth gates, or scrape restricted galleries.

## REQUIRED INPUTS
- Brief domain, missing capability or slot, and candidate source URLs or queries.

## PROCEDURE
1. Run `formforge research plan --project <path> --run <id>` to list unresolved selection gaps.
2. Inspect candidate sources, record exact commit or version, author, and license terms.
3. Decompose visual mechanisms into hierarchy, grid, type, palette, motif, motion, and accessibility notes.
4. Create original MIT implementations or verified licensed records without copying restricted assets.
5. Ingest validated source records with `formforge research ingest --source-record <path>`.

## VERIFICATION GATE
Verify every ingested record passes `static/provenance` license and hash checks.
Report `BLOCKED` or label offline fallback when external network access is unavailable.
