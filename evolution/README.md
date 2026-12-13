# Epoch 1 and Epoch 2 decision and handoff

**Keep the original (`f4021c4`) as the visual reference.** Epoch 2 froze an equalized Mode B browser-feedback protocol (`evals/rubrics/epoch2.md`, `evals/rubrics/epoch2.sha256`) after independent methods and accessibility audits (`evals/epoch2/protocol-review.md`). In Wave 1 on `gpt-6.2-sol`, `15/30` runs (`D05`, `D08`, `D14` × `old`, `probe`, `noprobe`, `parity`, `none`) completed before Codex CLI hit its hard usage limit (`evals/epoch2/interruption.json`). Mode B browser feedback eliminated `320 px @ 200%` root-text overflow on all `12/12` browser-enabled runs versus `1/3` for Pass 1–only `parity`, and `inspect.js` eliminated `D05` accessible-name mismatch (`0` serious normal-axe findings vs `5` widths on `D05-old`), yet in blind visual ballots `probe` lost `1/0/5 (17%)` to `old` and tied `3/0/3 (50%)` with `noprobe`. See the [Epoch 2 report](../evals/epoch2/report.md), [Epoch 2 hard-gate results](../evals/epoch2/results.md), and [Epoch 2 ballots](../evals/epoch2/ballots.md). `D15`, `D20`, `D27`, Rep 2, external competitors, and private holdouts remain `UNVERIFIED`. There is no release winner.

Start a new session from the [detailed agent handoff](AGENT-HANDOFF.md). Read [current status](current-best.json), [resume state](resume-state.json), [ledger](experiments.jsonl), [hypotheses](../research/hypotheses.md), [architecture](../research/architecture.md) and [replay instructions](../evals/README.md). Each ledger line is an experiment, with a Git parent and candidate, change list, actuals, evidence and decision. J reuses I without changing its tree. Public run deltas are candidate minus matched original totals. Read the named secondary control for ablations. Timings exclude interruptions and private runs. The [source audit](../research/autopsy.md) and [design notes](../research/sources.md) separate known behavior from proposed principles.

## Integrated result

J completed 30 scripted journeys on six pages across five widths. The matching originals completed 30 as well. Axe flagged the original reservation name at five widths and reported no violations on J. Both arms had zero measured initial horizontal overflow. All six J runs had [clean diagnostic observations](../evals/reports/checks/integrated.jsonl), despite independently reported visual weaknesses. See the [side-by-side frames](../evals/reports/comparison/README.md).

On the four matched development draws, J averaged 71,631 cumulative input tokens versus 82,098 for original, down 12.7%. Mean uncached input rose from 12,658 to 14,063, up 11.1%. Including V01 and V02 changes the uncached direction. Across all six draws J used 75,266 uncached tokens versus 84,177. Do not infer a stable cost benefit.

|J versus|Development wins / ties / losses|V01 and V02 wins / ties / losses|
|---|---|---|
|Original|3 / 1 / 4|0 / 0 / 4|
|No skill|4 / 1 / 3|2 / 0 / 2|
|Anthropic|4 / 1 / 3|4 / 0 / 0|
|Impeccable|4 / 1 / 3|UNVERIFIED|
|Taste|6 / 2 / 0|UNVERIFIED|
|Portable D|6 / 0 / 2|2 / 0 / 2|

Votes are correlated. Both judges rated the same images. J was never tested on the protected cases. Only E and original were run across V01–V16. No weighted overall score is available.

## Decision record

- Reject A as a wholesale replacement. A shorter entry did little to reduce cumulative reads. B split its first development comparison against the original and lost all four validation votes. Removing its direction exercise in C lost both judgments to B on one brief. Keep that ablation inconclusive.
- D used 65,142 mean input tokens compared with 82,098 for the original on four matched development generations, counting cache hits. Its 91.1 s average slightly exceeded the original 89.2 s. Visual votes against the original were 4–4 on development and 1–3 on the two validation samples. This supports an engineering experiment only.
- Reject E and F. Both recorded two wins, one tie and five losses against original on development. E recorded 12 wins, one tie and 19 losses across 16 validation cases. F clipped its watch at intermediate widths. E and F remain recoverable from their branches. See [decoded votes](../evals/reports/ballots.md) and [per-run observations](../evals/reports/results.md).
- Keep CI and integrity checks. The [negative tests](../evals/reports/checks/before.txt) caught two failures. Clean copies now pass both tests and the [reference validator](../evals/reports/checks/install.txt). The [host status](../research/compatibility.md) distinguishes discovery from generation.
- Keep G, H and I as browser diagnostics. Independent review reproduced two fixes and found a synthetic false alarm in G. I preserves adjacent spans. In the [extended replay](../evals/reports/checks/final-probe.jsonl), label selector sets differed from axe in 16 views across V06-E, V13-old, V14-E and V15-old. Differences include selector representation. Neither source alone proves conformance. The original 15 label flags came from just three reservation pages. Browser replay reproduced all 425 recorded initial excess widths, including repairs. [Three edited examples](../evals/repairs/README.md) demonstrate recovery with their originals retained.

## Independent follow-up

The [package reviewer](../evals/reports/package-review.md) found two root-text overflow cases and a clipped film-night title on J after the standard probes completed. The [supplemental replay](../evals/reports/checks/resize.jsonl) reproduced them. At 320 px with 200% root text, six of 59 pilot pages had heading fragments outside a clipping ancestor with no excess document width. The [V01-J capture](../evals/reports/checks/V01-J-enlarged.jpg) demonstrates the gap. The new [heading probe](../evals/reports/checks/heading.jsonl) located all seven flagged pages including one with document overflow. It raised no heading warnings on the 59 default-size views. The two checks share geometry assumptions. Treat these as triage results. The [clean archive checks](../evals/reports/checks/final-tests.txt) include three synthetic cases for enlarged text, local scrolling and decoration.

## Failure taxonomy and next tests

|Observed problem|Cause or uncertainty|Next discriminating test|
|---|---|---|
|Large reads after trimming prose|File enumeration and cache variation|Count commands and uncached bytes for the same guide with and without the optional library.|
|Screen fits but words stack|Narrow tracks, padding, arbitrary breaking|Replay a dense list with long translations and zoom. Compare leaf warnings with a reviewer’s examples.|
|Visible amount omitted from name|Static label masks dynamic descendants|Inspect the changing browser tree through min, max and cancellation. Include labelled-by, adjacent spans and hidden decorative icons.|
|Strong artwork, weak layout|F’s intrinsic ratio and V16-E’s narrow table escaped visual inspection during generation|Pre-register equal browser access for both arms. Require a second pass at the failing width and adjacent sizes.|
|Missing state or ambiguous probe|V13-E’s open brief never asked for Solo by name|Independently review the acceptance contract before a new epoch. Preserve the old result.|
|Machine test disagrees with reviewer|Axe flags the aria-hidden STRATA decoration in all five gallery sweep sizes. Visible contrast remains a review issue.|Compare reading flow and contrast with decoration removed. Keep the raw warning.|
|Unfinished execution|Interrupted processes and five recorded quota failures|Checkpoint per page, retain failed attempts, resume only absent outputs and keep recovered attempts separate.|

## Resume safely

1. Start on evolution/epoch1-evidence. Verify a clean checkout with `git status --short`, `sha256sum -c evals/rubrics/epoch1.sha256` and the commands in the [root guide](../README.md). Compare the committed summaries with the raw manifests. Inspect state frames through the viewer.
2. Recover the incumbent with `git worktree add --detach ../formforge-incumbent f4021c4` or create a new candidate with `git worktree add -b experiment/browser-feedback ../formforge-feedback HEAD`. Choose unused paths. The recovery branches also pin the original and the pre-mutation evidence. Keep failed candidates isolated.
3. Seek an independent methods review for the next epoch. Freeze equal tool budgets, full-flow assertions, multiple domains and repetitions before generating. Start with unused D03–D36. Do not train on V01–V16. Compare the original, J and a no-probe ablation against no skill and relevant competitors. Repeat controls if tasks, tools or scoring change.
4. Keep the six-case commitment outside this checkout. Ask the independent custodian to verify the previous receipts and select from the four unused cases only after a candidate merits confirmation. Never import private solutions. The first two reports both show ties on four checks. Contrast remained incomplete.
5. Review the process after each batch and at least every five experiments. Audit judge disagreement, repeated layouts, lost controls, activation, unused reads, cache variance and absence of human calibration. Stop an invalid comparison, preserve the attempt and freeze a reviewed revision before rebaselining. Keep the original gates and convergence requirements.

The public suite has only two sampled development briefs. Closed-loop generation, the other 34 development tasks, broader host coverage, manual functional acceptance, human calibration and a well-powered plateau are outstanding. Repository validators, local performance scores and the number of archived pages cannot settle these questions.
