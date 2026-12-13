# Replaying Formforge experiments

Read the [frozen rubric](rubrics/epoch1.md), [52 public briefs](tasks.tsv) and [experiment ledger](../evolution/experiments.jsonl). The public split is 36 development and 16 validation. Six more cases are under independent custody. Never stage a holdout, its key or its solutions here. Public validation is now exposed. Keep future tuning on development cases.

## Evidence first

- The [original checks](baselines/original.log) failed a missing changelog link. UI lint passed. The [baseline](baselines/sites/manifest.json) captures the pre-mutation pilots. Original D01 and D02 each completed five journey probes. D01 hid its total from the button name.
- The [run inventory](reports/results.md) joins measured time, input including cache, uncached input in the matched summary, output, HTML size, browser observations and [local Lighthouse data](reports/lighthouse.jsonl). Prices, energy, field performance, assistive technology experience, cross-agent consistency, discovery accuracy, complete manual gates and weighted totals remain UNVERIFIED.
- [Blind comparisons](reports/ballots.md) include the individual ratings and unmatched exploratory pairs. Read the matching judge and key JSON under reports/blind for criticisms tied to specific widths and states. Each seed has a separate key. Several packets share judges and control pages. These judgments do not represent independent human preferences.
- [Independent review](reports/independent.md), [repair evidence](repairs/README.md) and [interruptions](reports/interruption.json) remain separate from generated trials. Seventeen attempts without pages were retried. A complete V09 page recovered after interruption has unknown exit and runtime. It is excluded from voting. Private reports cover [one small case](reports/holdout.md) and [one additional case](reports/holdout-second.md), using the same six-case commitment.
- Start the [viewer](runners/gallery.py) with `python3 evals/runners/gallery.py`. It reads archived images and 390 px recordings directly. Select a brief, viewport, capture and two runs. It does not serve generated HTML.

## Conditions and limits

Codex CLI 0.172.0, gpt-6.2-sol, fresh read-only sessions with the default token limit and a 300 s wall limit per page. No sampling seed or exact model snapshot exposed. Generators saw only their staged guide if any, fixture if applicable and the brief in a shared wrapper. The prompt excludes scripts, browser use and external resources. The CLI flag disables the known personal copy. Check command traces for unintended reads. Task constraints are instructions, not an OS isolation guarantee. Work was batched at different times with different cache hits and contention. Single-file pages omit package builds and production integrations. This comparison cannot establish how a tool-heavy skill performs with all its tools enabled.

Guide roots for the [pinned sources](../research/competitors.md) were skills/frontend-design for Anthropic, skills/taste-skill for Taste and .agents/skills/impeccable for Impeccable. Original and experimental versions used skills/formforge. The no-skill arm omitted the guide sentence and directory. Only three external skills generated pages. First samples cover D01 and D02, plus V01 and V02 for selected arms. Matched second runs use suffix 2. The full validation comparison covers original and E. This is exploratory, with one generation per validation brief and repeated use of the first two validation cases.

Chromium 160.0.8195.19, Playwright 1.66.0, axe-core 4.14.1, Lighthouse 13.8.0. Five widths at 900 px height, viewport and full-page captures, state frames when reached, 390 px video, console, initial accessibility snapshot, reduced-motion reload and action logs. Local performance readings use a separate restricted server and may differ from the interactive render. The initial [probe records](baselines/probes/D01-old.json) preserve harness errors before correcting dialog scoping and input handling. Changes to selectors did not alter the frozen briefs, weights or acceptance contracts. V03–V16 use [supplementary interactions](runners/validation.mjs) and still need manual adjudication. V13-E did not expose the expected Solo button. Its state and channel recovery are UNVERIFIED. Solo is a hidden criterion in an open brief.

## Run from the repository root

Requires local Python, Git, Node, npm and a compatible Chromium install. Fresh generation additionally needs an authenticated Codex CLI with access to the pinned model. Use an isolated disposable environment when executing generated pages. Do not publish raw event logs. They can include guide text and session identifiers.

```sh
npm --prefix evals ci --ignore-scripts
(cd evals && npx playwright install chromium && npm test)
python3 -m unittest discover -s tests -v
work=$(mktemp -d)
git archive f4021c4 skills/formforge | tar -x -C "$work"
python3 evals/runners/generate.py D01 "$work/skills/formforge" "$work/runs/D01-old"
python3 evals/runners/generate.py D01 none "$work/runs/D01-none"
python3 evals/runners/generate.py D01 skills/formforge "$work/runs/D01-local"
node evals/runners/render.mjs "$work"/runs/*
node evals/runners/performance.mjs "$work"/runs/* > "$work/performance.jsonl"
node evals/runners/probe.mjs "$work"/runs/* > "$work/diagnostics.jsonl"
python3 evals/runners/archive.py "$work/runs" "$work/archive"
python3 evals/runners/repairs.py "$work/repairs"
node evals/runners/render.mjs "$work"/repairs/*
python3 evals/runners/summary.py
python3 evals/runners/results.py
```

For an offline replay, extract the selected tar.gz files from each suite’s sites directory to a fresh temporary folder and run render.mjs against the extracted run directories. Each archive includes prompt.txt, run.json, index.html, a command trace with output byte counts and width folders. The manifest records SHA-256 for each archive. Re-rendering may change timings, frames and video. Only archive.py needs the raw generation events. It cannot reconstruct redacted output.

## Independent review

Use `python3 evals/runners/blind.py 43 "$work/packet" "$work/extracted" --round initial` on extracted runs. Keep the sibling key away from reviewers. Supply only the packet, rubric and instructions to cite exact frames for each criticism. Require ordered triples of left alias, right alias and winner or tie, and ratings by alias for art direction, originality and composition followed by evidence. Decode only after saving judgments. The original packets used seeds 43/97 initial, 121/122 followup, 123/124 repeat, 131/132 art, 133/134 art-repeat and 141/142 validation. Reviewers sampled frames including 1440 initial, 390 full, 320 changed and 768 initial. Some contact sheets were scaled. Full source captures remain in the archives. Judge independence is limited by shared model family and repeated controls. No screenshot similarity score enters creativity.

The packaged candidate uses seeds 151/152 integrated and 153/154 integrated-repeat. Generate the contact sheets with `node evals/runners/sheets.mjs "$work"/packet/*/` before distributing them. The seed fixes aliases and pair order for exactly the same set of inputs. It has no effect on the model.

## Inventory and environment

The four archive manifests cover 16 initial runs, 37 challengers and repeats, 29 expanded validation records including the recovered extra, and six packaged runs. That gives 88 public pages and 440 initial width records. Of those, 295 completed narrow scripted probes, 140 recorded manual-review sequences and five V13-E records need selector or behavior review. The 17 attempts without pages account for 17 of 105 recorded public attempts, including interrupted and quota-limited processes. This is a completion metric, never a site defect rate. Five V12-old console messages describe autofocus blocked after a fragment change. No external request was recorded as blocked in the public manifests.

The [license inventory](reports/checks/licenses.json) records lockfile declarations for test dependencies, including MPL-2.0 for axe-core. These tools are excluded from the installed skill. The copy includes the repository MIT license and uses no external runtime package. The optional gallery and SVG library remain in the repository. Metadata validation and upstream declarations do not establish rights to third-party assets or independent clearance of generated artwork. No competitor runtime code was imported.

## Post-review stress test

The [independent package review](reports/package-review.md) motivated a separate replay. The [observations](reports/checks/resize.jsonl) and [118 full-page captures](reports/checks/resize.tar.gz) cover all 59 pilot pages. At 320 px one page exceeded viewport width initially. With the root font set to 200%, 36 did. Seven pages had heading fragments beyond an ancestor that clips horizontal overflow, including six with no page excess. This CSS stress condition is neither browser zoom nor a conformance test. Fixed pixel sizes and hidden text require separate review.

Both J repeats exceeded the viewport at enlarged text. V01-J clipped its headline [in the enlarged view](reports/checks/V01-J-enlarged.jpg) while reporting a 320 px document. Four matched original pages exceeded the viewport. These additional observations do not alter frozen scores.

The reviewer also identified two missing assertions. A [targeted replay](reports/checks/recheck-j.jsonl) confirmed both J shipment pages reported counts of 2, 2, 2, 1 and 1 from initial through All at all five widths. V02-J updated its caption, pressed button and rendered gradient stop colors from Sand to Ink and back at all widths. These implementation-specific checks apply only to those J outputs. They cannot support cross-arm scoring.

To reproduce, extract the baselines, reports and integrated site archives into the same new temporary folder. Run the following with that folder as EXTRACTED. The resize runner writes screenshots to a new temporary directory.

```sh
node evals/runners/resize.mjs "$(mktemp -d)" "${EXTRACTED:?}"/*-*
node evals/runners/recheck-j.mjs "$EXTRACTED"
```
