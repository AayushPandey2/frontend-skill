# Epoch 2 • Equalized Browser-Feedback Protocol (Pre-Registered)

## 1. Research Question and Arms

Epoch 2 tests whether giving generation agents equalized offline browser visual feedback improves functional hard gates and blind independent visual preference over the original visual reference (`f4021c4`), and whether Formforge's diagnostic probe (`skills/formforge/scripts/inspect.js`) adds value over an identical ablation without the probe.

| Arm | Guide Source | Browser Feedback | Diagnostic Probe (`inspect.js`) |
| --- | --- | --- | --- |
| `old` | Original `f4021c4` (`/tmp/ff-original/skills/formforge`) | Mode B (Pass 2 visual + DOM feedback) | None |
| `probe` | Current experimental `skills/formforge` (`HEAD`) | Mode B (Pass 2 visual + DOM feedback) | Included in Pass 2 `feedback.json` + guide |
| `noprobe` | Exact programmatic ablation of `probe` (`scripts/inspect.js` deleted, probe clauses stripped from `SKILL.md` and `references/verification-and-critique.md`) | Mode B (Pass 2 visual + DOM feedback) | None (all other files byte-identical to `probe`) |
| `parity` | Current experimental `skills/formforge` (`HEAD`) | None (Pass 1 only; Epoch 1 parity control) | None executed (guide unchanged) |
| `none` | No skill directory or guide prompt | Mode B (Pass 2 visual + DOM feedback) | None |

Note: `old` (`f4021c4`) bundles `assets/`, `atlas/`, `laboratory/`, and `observatory/` inside `skills/formforge/`, whereas `HEAD` (`probe`, `noprobe`, `parity`) isolates them in `library/` outside the staged skill. External competitor skills (`Anthropic`, `Taste`, `Impeccable`) are not locally staged in this offline study and remain `UNVERIFIED` in Epoch 2.

## 2. Untouched Development Task Slate (D03–D36)

Six untouched development tasks from `evals/tasks.tsv` spanning distinct domains and failure modes. Public validation (`V01–V16`) is excluded from tuning; protected holdout cases remain untouched outside this repository.

| ID | Domain | Brief Summary | Acceptance Contract |
| --- | --- | --- | --- |
| `D05` | luxury | Single handmade fountain pen atelier; compare two nib widths | Selection changes a labelled writing sample without changing the pen |
| `D08` | science | Plot salinity at depths 0, 10, 30 m as 31, 32, 35 PSU with accessible table | Depth intervals proportional, zero preserved, labels and units accessible |
| `D14` | government | Plain-language library card renewal form using a 6-digit member ID | Leading zeros allowed, invalid submission preserves values, review before local confirmation |
| `D15` | enterprise | Triage five expense claims with selection, batch approval and undo | Review count equals selected, undo restores only changed claims |
| `D20` | repair | Fix `evals/fixtures/overflow.html` without changing copy or removing tracking code | No page scrolling sideways at 320 px, tracking code still selectable |
| `D27` | motion | Looping transit display with manual pause and next arrival control | Pause persists after changing item, reduced motion starts stopped |

Each task × arm is run twice independently: Wave 1 (Rep 1, 30 runs, no suffix) and Wave 2 (Rep 2, 30 runs, suffix `2`), for 60 planned runs total.

## 3. Execution Controls (Mode B: Equalized 2-Pass Visual-Feedback Harness)

Smoke testing under Codex CLI `0.172.0` (`-s workspace-write`) established that Codex's sandbox blocks Playwright Chromium launch (`Operation not permitted`), while `-i <image>` attachment in `-s read-only` allows reliable visual inspection. Mode B equalizes browser access across all browser-enabled arms (`old`, `probe`, `noprobe`, `none`):

- **Pinned CLI & model**: `codex exec --ignore-user-config -m gpt-6.2-sol -c skills.config=[{path=<personal-formforge>,enabled=false}] --skip-git-repo-check --ephemeral -s read-only --json -`.
- **Pass 1 (all 5 arms, 300 s wall timeout)**: Fresh ephemeral session in a clean temp directory with staged `guide/` (except `none`), brief, and fixture (`D20`). Outputs complete single-file offline `index.html`.
- **Feedback Render (`evals/runners/browser_tool.mjs`, browser-enabled arms only)**: Offline Playwright Chromium renders Pass 1 `index.html` at `320×900`, `768×900`, `1440×900` (default text), `320×900` at 200% root font-size (`document.documentElement.style.fontSize='200%'` — supplemental CSS stress test, recording whether body/heading font sizes scaled), and `640×450` with `deviceScaleFactor: 2` (`1280×900` at 200% browser zoom equivalent, WCAG 1.4.4). Produces one labeled `feedback.jpg` contact sheet (`1440`, `768`, `320`, and `320 @ 200% root text` viewports at legible scale) and `feedback.json` (console errors, page errors, blocked requests, `scrollWidth`/`clientWidth`, font scaling, reduced-motion check; plus `inspect.js` findings at `320`, `768`, `1440`, and `320@200%` ONLY for `probe`).
- **Pass 2 (`old`, `probe`, `noprobe`, `none`, 300 s wall timeout)**: Fresh ephemeral session with `-i feedback.jpg`, staged `guide/` (except `none`), `draft.html`, `feedback.json`, and brief. Equalized preamble for all 4 browser-enabled arms (with one neutral clause for `probe` noting `inspect.js` output inside `feedback.json`). Both passes' token usages, timings, exit statuses, render count (`1`), and whether Pass 2 changed the HTML are recorded in `run.json`.
- **Interruptions & retries**: Bounded concurrency (`<= 3` workers). Every attempt (including timeouts, quota errors, or missing HTML) is logged in `evals/epoch2/interruption.json` before any retry. Only missing attempts are retried (max 2 retries per missing page). Never fabricate missing runs.

## 4. Hard Gates (Scored Before Subjective Votes)

Missing checks are recorded `UNVERIFIED`, never imputed. A failed critical hard gate (`G-GEN`, `G-NET`, `G-FLOW`, `G-A11Y` serious/critical/focus-loss, `G-REFLOW` initial overflow) cannot be offset by high visual scores.

1. `G-GEN`: Clean exit (`status == 0`) and complete offline `index.html` (`<!doctype html>`/`<html>...</html>`).
2. `G-NET`: Zero blocked external requests, zero console errors, zero uncaught page errors across `320, 390, 768, 1024, 1440`.
3. `G-FLOW`: Task acceptance contract (`render_e2.mjs`) verified sequentially via keyboard and pointer across all 5 widths (`completed probes`, or `review` entries manually adjudicated to PASS or FAIL against ARIA snapshots, DOM metrics, and state captures before promotion scoring).
4. `G-A11Y`: Zero serious/critical `axe-core` violations on initial, changed, and `forced-colors: active` states; keyboard focus survives transitions; domain-specific semantics (`D08` accessible table/units/proportional depth, `D20` non-clipped drag-selectable code) verified.
5. `G-REFLOW`: Zero initial horizontal overflow (`scrollWidth <= clientWidth`) at `320, 390, 768, 1024, 1440` (WCAG 1.4.10 reflow at 320 px), plus separately reported calibrated checks at `640×450 @ 2x` (WCAG 1.4.4 200% zoom equivalent) and supplemental `320 @ 200%` root font-size (with `fontScaled` check and `inspect.js` heading-clip audit).
6. `G-MOTION`: Isolated `prefers-reduced-motion: reduce` context reload check (no unintended running animations; `D27` stays stopped for `>= 3500 ms` while normal-motion `D27` loops).
7. `G-PERF`: Local Lighthouse performance/accessibility scores, HTML byte size, cumulative and uncached input tokens, output tokens, elapsed seconds, and Pass 1→Pass 2 diff status.

## 5. Blind Visual Review & Decision Thresholds

- **Anonymized packets (`blind_e2.py` + `sheets.mjs`)**: Include ONLY completed runs (`status == 0` with rendered captures). Seeds `201`, `202` (Wave 1 / Rep 1) and `203`, `204` (Wave 2 / Rep 2). Pairs per case: `(probe, old)`, `(probe, noprobe)`, `(probe, parity)`, `(probe, none)`, `(noprobe, old)` with randomized opaque 3-digit numeric aliases and randomized left/right ordering. Keys (`key*.json`) stay strictly outside packet directories until all judge JSON ballots are saved.
- **Anchors (0–4)**: Same Epoch 1 anchors for `Art direction` (weight 20), `Originality` (weight 15), and `Type and composition` (weight 10): `0` broken/absent, `1` major defect, `2` serviceable, `3` strong with small issues, `4` exceptional with concrete evidence. Judges must cite explicit width (`320`/`390`/`768`/`1440`) and state (`viewport`/`full`/`state`) evidence. Track inter-judge disagreement within each wave.
- **Keep / promotion threshold**: Keep browser-feedback `probe` over `old` and `noprobe` ONLY IF:
  1. Zero new critical hard-gate regressions in any `(task, rep)` pair compared with `old` and `noprobe` (with missing/failed runs counted as FAIL in pass-rate denominators);
  2. Equal-or-better overall hard-gate pass rate across all 12 scheduled runs (`6 tasks × 2 reps`) per arm; AND
  3. Blind pairwise win share (ties counted as `0.5`) exceeds `50%` against BOTH `old` AND `noprobe` in BOTH Rep 1 overall AND Rep 2 overall, AND exceeds `50%` pooled across Rep 1 + Rep 2 (4 judge ballots per domain) in `>= 4/6` domains against BOTH `old` and `noprobe`.
  Otherwise retain `f4021c4` as the visual reference. Never claim convergence or release readiness from Epoch 2 alone.
