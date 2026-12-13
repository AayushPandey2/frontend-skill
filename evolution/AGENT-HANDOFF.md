# Formforge handoff for the next agent

## Mission

Continue improving the frontend skill in this repository. Optimize generated websites across briefs and agents, not document length. This is experimental work. Do not claim Formforge is best or release ready. The original is the visual incumbent. Change it only when a frozen, independently reviewed experiment supports the claim.

The user authorized broad repository changes on isolated branches or worktrees. Preserve Git history, licenses, benchmark freeze, protected holdout custody, and unrelated changes. Do not force push, delete history, inspect private holdout material, expose raw agent logs, or modify a remote. There is no background job. Commit evidence checkpoints.

## First actions

1. Run `git status -sb`, `git branch -avv`, and `git log --oneline --decorate -16`. Epoch 1 evidence is on `evolution/epoch1-evidence` (`25521af`), and Epoch 2 (partial Wave 1) is on `experiment/epoch2-browser-feedback`. Review current Git state before modifying anything.
2. Read this guide, [decision record](README.md), [machine status](current-best.json), [resume state](resume-state.json), [experiment ledger](experiments.jsonl), [Epoch 1 rubric](../evals/rubrics/epoch1.md), [Epoch 2 protocol](../evals/rubrics/epoch2.md), [Epoch 2 report](../evals/epoch2/report.md), [benchmark instructions](../evals/README.md), [competitive research](../research/competitors.md), [architecture](../research/architecture.md), [autopsy](../research/autopsy.md), [host report](../research/compatibility.md), and [hypotheses](../research/hypotheses.md). Inspect screenshots before making visual claims.
3. Verify `sha256sum -c evals/rubrics/epoch1.sha256` and `sha256sum -c evals/rubrics/epoch2.sha256`. Preserve both Epoch 1 and Epoch 2 frozen files and results.
4. Test the repository using: `python3 scripts/validate.py --check`, `python3 scripts/validate.py --lint-ui library/laboratory/`, `python3 -m unittest discover -s tests -v`, and `npm --prefix evals test`. Chromium is needed for browser tests. Re-run checks; do not infer current status from older results.
5. Inspect `git worktree list` and `git branch -avv` before creating worktrees. `/tmp/ff-original` was a read-only detached checkout of `f4021c4`; check whether it exists. `recovery/formforge-f4021c4` also preserves the original. Recorded `main` and `origin/main` point to `f4021c4`.

## Repository map

- `skills/formforge/` is the installable package. `SKILL.md` is its portable entry. Keep instructions concise and route specific work to playbooks. `scripts/inspect.js` is a read-only browser diagnostic for layout, labels, headings, text splits and other review targets. Its flags are heuristics, never conformance proof.
- `library/` has optional lab examples, atlas methods, assets and observatory research. The source checkout retains the full library. The installed package should work without it.
- `evals/tasks.tsv` has 52 public briefs: D01–D36 development and V01–V16 validation. `evals/rubrics/epoch1.md` has the frozen gates and subjective anchors. Fixtures are in `evals/fixtures/`.
- `evals/baselines/sites/`, `evals/reports/sites/`, `evals/validation/sites/`, and `evals/integrated/sites/` have 88 public generated-page archives, including one recovered extra with incomplete process metadata. Archives include output, prompt, command trace, captures and observations. `evals/reports/blind/` has judgments and separate alias keys. Keep keys away from reviewers until their ratings are saved.
- `evals/reports/checks/` has browser and CI records. `evals/repairs/` has three hand-edited demonstrations that must not be included in generated-site scores. `evals/viewer.html` and `evals/runners/gallery.py` compare archived media without serving generated markup.
- `research/` contains competition research, source notes, compatibility, architecture, and repository autopsy.
- `evolution/experiments.jsonl` is the ledger. Each record has commits, actuals, decision, limitations and evidence paths. Record null and failed experiments too. Update `current-best.json` and `resume-state.json` as findings change.

## Current evidence and conclusions

- Original baseline `f4021c4908d01ea28b1e0172868a4d57c12a57bb` is preserved. The benchmark freeze is `33d8f39dee2ed8ca5418de19040c37f6f58aaf58`. Pilot archive commit is `9ff014930663caf953e551dc30eca1aa096d8d19`.
- Architecture challengers A–F and tooling studies G–L are isolated in local branches. Inspect `git branch --list 'experiment/*'`. The letter is not proof of success. Use the ledger and hypothesis log.
- J was generated at `b6d320c2de605762b17fa2f13669f99b3a4e857a`, integrating the D architecture and browser diagnostics. The latest package adds an enlarged-heading diagnostic. J has not been generated again after that addition, so do not attribute a website score to it.
- J’s blind development comparisons with original were 3 wins, 1 tie, 4 losses. It lost all 4 votes on the two sampled validation briefs. It did well on two shipment-desk comparisons and poorly on two print-workshop comparisons. Judges and pages were reused, so these are correlated observations.
- On four matched development generations, J averaged 71,631 cumulative input tokens compared with 82,098 for original, down 12.7%. Uncached input increased 11.1%, from 12,658 to 14,063. Average times were 82.3 s versus 89.2 s. Including the two validation pages changes the uncached direction. No stable cost savings are established.
- J completed 30 scripted journeys across six pages and five widths, matching the 30 original completions. Axe flagged the original workshop reservation name at five widths and reported no J violations. Zero axe findings do not prove conformance. Generators could not use the diagnostic, so its value during creation remains unknown.
- Independent review found text enlargement problems. At 320 CSS px, a 200% root font produced document overflow on 36/59 pilot pages. Six additional pages clipped headings without document overflow. The added diagnostic flagged all seven observed heading cases, and none of the 59 default-size views. This stress is not browser zoom. Its geometry heuristic needs broader human review. Evidence is in `evals/reports/package-review.md`, `checks/resize.jsonl`, `checks/heading.jsonl`, and `checks/resize.tar.gz`.
- Four protected cases remain. Two have been used by an independent custodian. Keep all private sources outside the repository. The custodian must verify receipts before using another case. Never show private solutions to generation agents.
- Convergence is not reached. Only two briefs received the full architecture comparison. There are no ten consecutive well-powered null experiments, completed hard gates, broad browser-assisted tests, human calibration or cross-agent generation. There is no release winner.
- Epoch 2 (`experiment/epoch2-browser-feedback`, freeze `370af7fe8791b41a6b534d7803c490d48fff119c`) froze an equalized Mode B browser-feedback protocol (`evals/rubrics/epoch2.md`) after independent methods and accessibility audits (`evals/epoch2/protocol-review.md`). `15/30` Wave 1 runs (`D05`, `D08`, `D14` × `old`, `probe`, `noprobe`, `parity`, `none`) completed before Codex CLI hit its usage limit (`evals/epoch2/interruption.json`). All `12/12` browser-feedback runs fixed `320 px @ 200%` root-text overflow (vs `1/3` `parity`) and `inspect.js` eliminated `D05` label mismatch (`0` serious normal-axe violations vs `5` widths on `D05-old`), yet blind review (`evals/epoch2/ballots.md`) gave `probe` `1/0/5 (17%)` vs `old` and `3/0/3 (50%)` vs `noprobe`. `D15`, `D20`, `D27`, Rep 2, external competitors, and holdouts remain `UNVERIFIED`. See `evals/epoch2/report.md`.

## Recommended next epoch

The highest-value question is whether agents produce better pages when they can render, inspect and repair their own output. Freeze a controlled experiment before generating.

1. Write a concise protocol and ask a method reviewer to challenge it. Set arms, tools, model, prompt, time and token limits, fresh-context rules, repetition, failure handling, measures and decision thresholds first. Minimum arms are original, current package with browser feedback, and an otherwise identical no-probe ablation. Include no-skill and a relevant external skill where resources allow. Add a parity arm because previous generation prohibited browser use.
2. Optimize only against development tasks D03–D36. Include different domains and difficulty: simple interfaces, dense workflows, distinctive identity, responsive stress, public services, existing-site repair, animation and data display. Generate multiple independent runs per task. Do not tune against V01–V16, which reviewers have already seen. Keep protected cases with the independent custodian.
3. If agents use browsers, give every arm the same browser, screenshots, commands and time. The treatment can render, inspect, repair and repeat. The ablation gets equal browser access but no Formforge probe. Log tool calls and renders. A clean probe cannot establish visual quality or usability.
4. Have an independent accessibility reviewer calibrate any new 200% text, zoom, reflow, long-string or intentional-scroll conditions. Freeze and hash a new benchmark version before running it. Keep epoch 1 records intact.
5. Score hard gates before subjective votes. Record task assertions, error/empty flows, keyboard and focus, responsive layout, names, contrast, console/network, reduced motion, bundle and performance, adherence and context. Missing evidence is `UNVERIFIED`. Failed hard gates cannot be offset by good visual ratings.
6. Blind alias packets and interleave arms. Reviewers must not have generated those pages. Ask for specific evidence at known widths and states. Recruit multiple independent reviewers and track disagreement. Preserve the prompts, sample size, and rubric unchanged after inspecting results.
7. Record every attempt, including interruption and missing page. Resume only missing attempts. Preserve commands and failure records, redact secrets, and archive HTML, captures, video and browser reports. Update manifests and summaries.
8. Keep the browser-feedback design only if it improves independent preference and functionality across tasks and repeat runs without critical regressions. If mixed, retain the original as reference. Do not claim convergence without evidence for every release condition.

## Isolated setup and commands

Check paths before making worktrees. A POSIX example:

```sh
git worktree add -b experiment/next-epoch ../formforge-next evolution/epoch1-evidence
mkdir -p /tmp/formforge-next-runs
npm --prefix evals ci --ignore-scripts
(cd evals && npx playwright install chromium)
```

Deterministic checks:

```sh
python3 scripts/validate.py --check
python3 scripts/validate.py --lint-ui library/laboratory/
python3 -m unittest discover -s tests -v
npm --prefix evals test
sha256sum -c evals/rubrics/epoch1.sha256
```

One generation and render:

```sh
python3 evals/runners/generate.py D03 skills/formforge /tmp/formforge-next-runs/D03-candidate
node evals/runners/render.mjs /tmp/formforge-next-runs/D03-candidate
node evals/runners/performance.mjs /tmp/formforge-next-runs/D03-candidate
node evals/runners/probe.mjs /tmp/formforge-next-runs/D03-candidate
```

The historical runner used Codex CLI 0.172.0, model string `gpt-6.2-sol`, a 300 s timeout and the exposed default token allowance. Model and tool availability can change. Check it before comparing. The old runner requests offline, read-only, single-file HTML and forbids browser use by the generator. Change this only in a new reviewed epoch and equalize tools. Nonzero exit or missing complete HTML is not a successful page.

Rendering uses offline Chromium with the built-in D01/D02/V01/V02 probes and supplementary V03–V16 assertions. Selectors sometimes require review. Never overwrite archived outputs. Use new directories:

```sh
node evals/runners/render.mjs /tmp/formforge-next-runs/*
node evals/runners/performance.mjs /tmp/formforge-next-runs/* > /tmp/formforge-next-performance.jsonl
node evals/runners/probe.mjs /tmp/formforge-next-runs/* > /tmp/formforge-next-probes.jsonl
python3 evals/runners/archive.py /tmp/formforge-next-runs /tmp/formforge-next-archive
node evals/runners/resize.mjs /tmp/formforge-next-resize /tmp/formforge-next-runs/*
```

`recheck-j.mjs` contains J-specific checks. Do not use its selectors for unrelated runs or as a blind cross-arm score. The resize test sets root text to 200%, which is not browser zoom.

For blind reviews, extract only selected public archives to a fresh directory. Generate aliases and sheets, then keep the sibling key away from the reviewer until ratings are saved:

```sh
python3 evals/runners/blind.py 201 /tmp/formforge-next-packet /tmp/formforge-next-runs --round integrated
node evals/runners/sheets.mjs /tmp/formforge-next-packet/*/
```

Check the packet generator filters against the chosen arm names. `integrated` currently selects J and its suffix controls. Update it for new arms in the experimental worktree. Ask reviewers to see only brief, rubric and packet, then preserve their original responses before decoding. Do not treat the random alias as a model randomness seed.

After experiments update ledger, status files, README and evidence summary. Make sure every ledger commit exists and every evidence path exists. Rebuild summaries with `python3 evals/runners/results.py` and `python3 evals/runners/summary.py`. Reconcile manifests, Lighthouse records, votes and generated-run counts. Commit checkpoints. Do not push without a specific request.

## Known limits

- J’s broad architecture comparison used only D01 and D02. It has only one run each on V01 and V02 plus development repeats. Do not generalize to 52 tasks.
- Full V01–V16 comparison covers original and E, not J. E results cannot establish J’s performance there.
- Only Anthropic, Taste and Impeccable generated competitor pages. Research on other projects is source inspection only.
- Visual ratings used a small group of shared-model reviewers. No human calibration or user preference study. Some contact sheets were scaled. Votes are correlated.
- The 50-task protocol ambition is unmet. Four pages got full J treatment. No claim of completing that experiment scale is supported.
- Lighthouse results are lab readings, not field performance.
- Axe leaves incomplete checks. No screen-reader or real zoom study was completed. Forced colors and broader keyboard flows need further coverage.
- The probe misses `aria-labelledby` and may flag equivalent or hidden content. Heading text geometry is heuristic.
- The laboratory sweep has an unresolved axe warning for aria-hidden STRATA artwork.
- Do not publish unredacted agent event logs. The archive script omits raw events to remove guide text and thread IDs.
- Most host platforms are unverified. Codex and Copilot were only partially tested. Discovery does not establish generation quality or permission parity.

## Message to paste into a new agent

> Continue the authorized Formforge Epoch 2 experiment from `experiment/epoch2-browser-feedback`. Read `evolution/AGENT-HANDOFF.md`, `evolution/README.md`, `evolution/resume-state.json`, `evals/rubrics/epoch2.md`, `evals/epoch2/report.md`, `evals/epoch2/interruption.json`, Git history, and working-tree status first. Preserve original commit `f4021c4908d01ea28b1e0172868a4d57c12a57bb` as visual control and never modify `evals/rubrics/epoch1.sha256` or `evals/rubrics/epoch2.sha256` targets. Never access the protected holdout. Verify hashes and tests, then resume the remaining 45 Epoch 2 runs (`D15`, `D20`, `D27` Rep 1 and all 6 tasks Rep 2) using `evals/runners/generate_e2.py`, evaluate with `render_e2.mjs`, archive with `archive_e2.py`, run blind review (`blind_e2.py`), score hard gates before subjective votes, and update `evals/epoch2/report.md`, `evolution/experiments.jsonl`, status files, and this handoff.
