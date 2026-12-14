# Disclosed development trial

The [registration](register.json) was committed at 1d5f3a9 before generation. Six fresh builder contexts each produced a whole batch in its assigned randomized task order. Each configuration has two independent batches. Pages within a batch share code and visual decisions. Configuration start times were staggered. The same inherited Codex model and tools were requested throughout. Exact backend version, token counts and monetary cost were unavailable.

A used Formforge at 60bd29e. B used Taste at 952435f63acece7d2fcb4b4d3c1786c1c43603e0. C used the working V4 router and planner during development. Later engine changes have not been rebenchmarked. Each builder received a suggested budget of about 5,000 generated tokens, one generation and one optional repair. C1 used a repair. The first C1 attempt remains under .formforge/builds/c1/.planner/attempt1. Builders received the same original HTML, CSS, SVG, vanilla JS and system font constraint. This excluded Taste's starter assets, photo collection and external fonts. Builders used design guidance and some scripts, without executing every skill gate.

## Observations

|Configuration|Builds|Action checks passed|Overflow observations|Serious or critical axe findings|Median transferred bytes|
|---|---:|---:|---:|---:|---:|
|Baseline|24|48/48|0/120|0 in 48 runs|3613|
|Taste|24|48/48|0/120|0 in 48 runs|4646.5|
|V4 development|24|48/48|0/120|0 in 48 runs|4996.5|

The action check required a named button and new result text after activation. Chromium exercised touch and mouse. The axe scans covered initial mobile and desktop views. The sites are illustrative single-action demonstrations. Identical observed machine outcomes provide limited evidence about regression risk.

Three independent critic contexts each ranked eight anonymous triptychs. Each triptych showed the complete desktop page, mobile page and mobile result state. Reviewers received the brief and expected action. Each triptych had one reviewer. The critics assessed static views only. No reviewer assessed recordings, loading or error states. These rankings cannot establish the full release rubric.

|Pair|Wins|Ties|Losses|Observed preference|Approximate Wilson 95% interval|
|---|---:|---:|---:|---:|---:|
|V4 versus baseline|18|0|6|75.0%|55.1–88.0%|
|V4 versus Taste|22|0|2|91.7%|74.2–97.7%|

Ties stay in the denominator. The intervals assume independent decisions. Shared briefs, builders and reviewers introduce clustering. Removing any one brief leaves V4 versus Taste between 90.9% and 95.5%. These are development results. No sealed holdouts were supplied. Historical holdouts were disclosed.

Critics found inconsistent ledger totals and descriptions, cramped mobile lettering, repeated documentation navigation and an unlabeled spending bar. V4 also used the most bytes. Improve state-specific descriptions and mobile typography before another independent trial.

## Evidence

The [summary](summary.json) maps anonymous numbers to build hashes. The [reviews](review.json) retain all criticisms. The local evidence directory is .formforge/trial-Izfwnp. The earlier run .formforge/trial-GX2J60 overlapped repairs and was excluded before judging. The final reporter checked all build hashes. Keep the raw evidence archive with this checkout.

To replay, restore the builds under .formforge/builds/KEY/ID/index.html. Run `npm run benchmark`. Run `node benchmarks/v4/blind.mjs TRIAL` on the new directory. Obtain fresh rankings for its randomized images. Store critic1.json through critic3.json under TRIAL/blind. Run `node benchmarks/v4/report.mjs TRIAL`. Never reuse previous rankings with a different mapping.

Use `node benchmarks/v4/gallery.mjs .formforge/trial-Izfwnp` to rebuild the local gallery from the committed trial mapping.
