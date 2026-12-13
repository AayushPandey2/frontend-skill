# Epoch 2 Pre-Freeze Protocol & Accessibility Review

Two independent `research` subagents audited the Epoch 2 protocol and runners prior to freezing `evals/rubrics/epoch2.sha256` and prior to any website generation. Below are their complete unedited critiques followed by the pre-freeze resolutions applied.

---

## 1. Independent Methods Review (Unedited)

# Adversarial Methods Review — Formforge Epoch 2

Verified against `evals/rubrics/epoch2.md`, `evals/runners/*_e2.py`, `evals/runners/browser_tool.mjs`, `evals/runners/render_e2.mjs`, `tests/test_epoch2.py`, `tests/test_validate.py`, `scripts/validate.py`, and `evals/tasks.tsv`. (Note: `python3 scripts/validate.py --check` and `python3 -m unittest discover -s tests -v` currently pass: 18 tests run, 2 skipped, 0 errors.)

### P0 — Blocking Methodological Flaws

1. **D14 (`render_e2.mjs:75-100`): `memberInput` grabs `.first()` input, breaking valid forms with prior fields and timing out on hidden inputs.**
   - `memberInput` (`render_e2.mjs:75`) selects `.first()` across `input[type=text],input[type=tel],input[inputmode=numeric],input:not([type=checkbox]):not([type=radio]):not([type=submit]):not([type=button])`.
   - If a valid form places Full Name, Email, or Library Branch before the Member ID input, `render_e2.mjs:81,89` types `'123'` and `'004219'` into the **Name** field, while `otherInputs.nth(1)` (`render_e2.mjs:93-99`) types `'Ada Lovelace'` into the **Member ID** field, guaranteeing a false `G-FLOW` failure.
   - `memberInput` also lacks `:visible`, so any `<input type="hidden">` causes `fill()` to time out.
   - Meanwhile, `confirmBtn` (`render_e2.mjs:108-113`) is optional (`if (await confirmBtn.count() && ...)`), so a form missing the required local confirmation step (`tasks.tsv:15`: *"review before local confirmation"*) still passes `completed probes`.

2. **D15 (`render_e2.mjs:118-143`): Header "Select all" checkbox inversion, trivial `/\b2\b/` false positive, and missing review/undo assertions.**
   - `boxes = page.locator('input[type=checkbox]:visible')` (`render_e2.mjs:118`) takes `nth(0)` and `nth(1)`. If a table includes a standard header "Select all" checkbox as `nth(0)`, pressing `Space` selects all 5 claims and clicking `nth(1)` deselects 1, leaving 4 selected. Custom `[role="checkbox"]` or `sr-only` styled checkboxes also fail `count() >= 5`.
   - `assert.match(afterSelect, /\b2\b/)` (`render_e2.mjs:126`) passes falsely whenever any claim ID, dollar amount, or date on the page contains `2` (e.g., `#2`, `$200`, `Feb 2`).
   - Lines 129–142 never verify that the batch-approval review count equals `2`, nor that `Undo` restores **only** the 2 changed claims (`tasks.tsv:16`: *"Review count equals selected, undo restores only changed claims"*).

3. **D27 (`render_e2.mjs:174-193, 271-276`): 1600 ms settle window is shorter than typical transit intervals and breaks on live clocks.**
   - Both the pause-persistence check (`render_e2.mjs:188`) and reduced-motion check (`render_e2.mjs:274`) wait only `1600 ms`. Any looping transit display with a 2 s, 3 s, or 5 s rotation interval falsely passes both checks even if `Pause` fails to persist or reduced motion auto-advances.
   - Conversely, comparing full `body.innerText()` (`render_e2.mjs:189-190, 275`) falsely fails any transit display that shows a live updating clock/seconds ticker even when arrival item rotation is properly paused.

4. **D08 (`render_e2.mjs:53-72`) & D20 (`render_e2.mjs:146-171`): Critical acceptance criteria unverified / bypassed in `completed probes`.**
   - **D08**: `render_e2.mjs:54-66` checks `'31','32','35','PSU'` and `rows >= 3 && headers >= 2`. It never checks depth tokens (`0`, `10`, `30`), allows a 2-data-row + 1-header-row table (`rows === 3`), and **never verifies proportional depth intervals or preserved zero** (`tasks.tsv:9`, `epoch2.md:24`), marking broken/truncated charts as `completed probes` instead of `review`. Also `render_e2.mjs:68-69` calls `.focus()` on the first `[tabindex]` without `:visible`, risking spurious failure on hidden elements.
   - **D20**: `render_e2.mjs:151-167` checks `documentElement` overflow and `window.getSelection().toString()`. If a repair applies `overflow: hidden; text-overflow: ellipsis` on the `<code>` element or `<main>`, document overflow is `0` and `sel.toString()` still returns the full DOM text, so a visually clipped/truncated tracking code falsely passes `completed probes`.

5. **Ambiguous Promotion & Decision Threshold (`epoch2.md:58-62`) vs. Scoring Code (`results_e2.py:39-43, 55-56`, `summary_e2.py:42-109`).**
   - **Correlated judge pooling & undefined replication rule**: `epoch2.md:56, 61` assigns 2 judges per wave (`judge201`/`202` in Rep 1, `judge203`/`204` in Rep 2) evaluating the same 6 pages per arm, and requires `> 50%` win share *"replicated across >= 4/6 domains and both repetitions"*. `results_e2.py:39-43` pools correlated judge votes into flat `Overall`/`Rep 1`/`Rep 2` averages and **does not compute per-domain win shares or the `>= 4/6` domain check**. It is also unspecified whether `>= 4/6 domains and both repetitions` means `(a)` `>= 4/6` domains `> 50%` in Rep 1 AND `>= 4/6` in Rep 2 (note: with 2 judges/rep, a 1–1 split is `50%`, not `> 50%`), `(b)` `>= 4/6` domains `> 50%` pooled across reps PLUS overall `> 50%` in each rep, or `(c)` something else.
   - **Hard-gate regression / pass-rate ambiguity**: `epoch2.md:59-60` requires *"Zero new critical hard-gate regressions"* and *"Equal-or-better hard-gate pass rate across all 6 tasks"*, without specifying whether regressions are evaluated per `(task, rep)` pair or per task, or how `review` (`G-FLOW`) and missing/failed runs (`UNVERIFIED`, `epoch2.md:44`) enter the pass-rate denominator (`summary_e2.py:84-88` silently converts `review` and missing `obs` into `False`).

### P1 — Important Improvements Before Freeze

1. **D05 (`render_e2.mjs:29-50`): Radio/tab keyboard activation & selector bias.**
   - `nibButtons` (`render_e2.mjs:29-31`) includes `input[type=radio]` with `.filter({ hasText: ... })`, which never matches void `<input>` elements; `radios` (`L32`) misses `sr-only`/visually-hidden radios; and `nibButtons` lacks `:visible` (matching unrelated buttons containing `"nib"`, `"F"`, `"M"`, `"B"`).
   - Pressing `Enter` on `[role=radio]`/`input[type=radio]`/`[role=tab]` (`render_e2.mjs:39`) is wrong per ARIA (expects `Space`/`ArrowRight`), then line 40 silently falls back to `.click()`, masking keyboard failures. Line 48–49 also logs `restored` without asserting restoration or checking that the pen drawing stayed unchanged.

2. **Prompt & Failure/Timeout Asymmetries in `generate_e2.py`.**
   - **Pass 2 prompt asymmetry (`generate_e2.py:245-246`)**: Only `probe` receives `' Review the inspect.js probe findings inside feedback.json alongside the screenshots.'`
   - **No Pass 2 fallback / Pass 2 timeout shorter than Pass 1 (`generate_e2.py:252, 267-269`)**: Pass 2 has `240 s` (vs `300 s` in Pass 1).
   - **Non-greedy `</html>` truncation (`generate_e2.py:131`)**: `re.search(..., .*?</html>)` stops at first `</html>`.
   - **First-turn `usage` capture (`generate_e2.py:129`)**: takes only first `usage` event.

3. **`browser_tool.mjs` Contact Sheet Legibility & `inspect.js` Failure Asymmetry.**
   - `320-text200` `fullPage: true` squished by `.narrow img { max-height: 780px; width: auto }`.
   - Uncaught `inspect.js` exception could fail `probe` asymmetrically.

4. **Missing Runs Break `blind_e2.py` Packets & Key Naming Mismatch with `results_e2.py`.**
   - Failed Pass 2 dirs assigned aliases with zero `.jpg`s; `.key` vs `key*.json` naming mismatch; hardcoded Rep 2 judge filenames.

5. **`summary_e2.py` & `render_e2.mjs` Gate Coverage Gaps (`epoch2.md:47-51`).**
   - `summary_e2.py` omits `G-MOTION`, `G-A11Y` focus-loss, and `G-NET` aggregates.

### P2 — Minor Notes / Acceptable Limitations

- Orphan sentence `"The heuristic covers short Latin letters and digits in leaf cells and buttons."` in `noprobe`.
- `old` (`f4021c4`) bundles catalogs inside `skills/formforge/`, whereas `HEAD` isolates them to `library/`.
- `scripts/validate.py` checks all `.html`/`.md` under repo root, so keep raw extracted runs in `/tmp` and only `.tar.gz` archives in `evals/epoch2/archives/`.
- `Promise.all(widths.map(...))` causes CPU contention across widths.

---

## 2. Independent Accessibility Review (Unedited)

# Epoch 2 Accessibility Audit Critique

Audited `evals/rubrics/epoch2.md`, `evals/runners/browser_tool.mjs`, `evals/runners/render_e2.mjs`, `skills/formforge/scripts/inspect.js`, `evals/runners/resize.mjs`, `evals/fixtures/overflow.html`, `evals/tasks.tsv`, `evals/runners/archive_e2.py`, and `evals/runners/summary_e2.py`.

### P0 — Blocking Accessibility Measurement Flaws

1. **Calibration & conflation of `fontSize='200%'`, `zoom='2'` at 320px, and WCAG 1.4.4 / 1.4.10**
   - `document.documentElement.style.zoom = '2'` inside `320×900` tests ~160px (~800% desktop zoom), not WCAG 1.4.4 (200% = `640px`) or 1.4.10 (400% = `320px`).
   - `root.style.fontSize = '200%'` leaves `px`-locked typography unscaled while penalizing `rem`-based pages; `browser_tool.mjs:132` squishes tall `fullPage` `320-text200` shots.

2. **D20 (`overflow.html`) fails to detect silent `overflow: hidden` clipping and tests selectability non-realistically**
   - Silent `overflow-x: hidden`/`clip` passes `overflow === 0`; `Range.selectNodeContents` bypasses `user-select: none` on ancestors, `pointer-events: none`, and clipping.

3. **Keyboard & Focus Contracts (`G-A11Y`) are Unenforced in `render_e2.mjs`**
   - Focus survival never asserted; `D05` falls back to `.click()` on keyboard failure; `D14`/`D15`/`D27` do not test `Tab`/keyboard focus survival.

4. **Task Acceptance Probes in `render_e2.mjs` Have Severe False Positives (D05, D08, D14, D15)**
   - Same issues as flagged in Methods Review P0.1–P0.4 plus missing `D05` restoration check and `D08` proportional depth / zero preservation.

5. **Reduced-Motion & D27 Auto-Advance Checks (`G-MOTION`) Have Timing, Isolation, and Gate Gaps**
   - `1600ms` too short; same `BrowserContext` leaks `localStorage`/state into `text200`, `zoom200`, and `reducedMotion`; `summary_e2.py` omits `G-MOTION`.

6. **Zero `forced-colors: active` Verification in Epoch 2 Runners**
   - Neither `browser_tool.mjs` nor `render_e2.mjs` runs `emulateMedia({ forcedColors: 'active' })`.

### P1 — Important Improvements Before Freeze

1. **Heading-Clip Heuristics (`inspect.js` & `resize.mjs`) False Positives & Negatives**: `resize.mjs` lacks `shown()`/`bounds.width > 1`; `inspect.js` breaks on `overflow-x: auto` coerced from `overflow-y: auto` and misses vertical clipping. (Retained unmodified as `skills/formforge/scripts/inspect.js` known limitation in Epoch 2 rather than changing the diagnostic under study mid-study.)
2. **Incomplete `axe-core` & Accessible-Name Coverage Across States**: Missing `axe` on `D14` error/confirmation, `D15` post-undo, and `D05` restored state.
3. **`D27` Text-Diff Check Conflates Live Clocks / Hidden Slides**.

### P2 — Minor Notes / Known Heuristic Limits

- `inspect.js` border-box tolerance, leaf-only word-break heuristic, and document-wide heading level scalar documented as known diagnostic heuristic limits.

---

## 3. Pre-Freeze Resolutions Applied

Every P0 and P1 item in the Epoch 2 protocol and runners was resolved before freezing `evals/rubrics/epoch2.sha256`:

1. **Zoom & text-scaling calibration (`browser_tool.mjs`, `render_e2.mjs`, `summary_e2.py`, `epoch2.md`)**: Replaced `320px @ zoom: 2` with WCAG 1.4.4 `640×450 @ deviceScaleFactor: 2` (`1280×900` @ 200% browser zoom equivalent), added `bodyFontScaled`/`headingFontScaled` detection on `320 @ 200%` root font-size (so `px`-locked pages are explicitly flagged), ran `inspect.js` under `text200` in `render_e2.mjs`, and switched `feedback.jpg` `320-text200` to unscaled `viewport` framing so Pass 2 judges legible pixels.
2. **Isolated contexts & sequential execution (`render_e2.mjs`)**: Replaced concurrent `Promise.all(widths)` with sequential per-width evaluation and opened fresh `BrowserContext` instances for `text200`, `zoom200`, `forcedColors: 'active'` (with `axe-core`), and `reducedMotion: 'reduce'`.
3. **Hardened task acceptance & keyboard/focus contracts (`render_e2.mjs`)**:
   - `D05`: Explicit visible control matching, keyboard `ArrowRight`/`Space`/`Enter` activation without `.click()` fallback, focus survival assertion, sample change + restore assertion, and post-restore `axe`.
   - `D08`: Requires `0, 10, 30, 31, 32, 35, PSU`, `>= 4` table rows with headers and depth/salinity pairs, and logs SVG geometry for manual proportional-interval verification.
   - `D14`: Targets Member ID input by label/placeholder/name/id (`:visible`), fills auxiliary inputs first, tests keyboard invalid `'123'` preservation + `errorAxe`, tests `'004219'` keyboard review + `stateAxe`, requires visible confirmation button + confirmation output + `confirmAxe` + focus survival.
   - `D15`: Excludes "Select all" checkboxes, activates 2 claims via keyboard `Space` + click, asserts selection count `2` in status/button/label text, asserts only the 2 selected rows update on `Approve`, asserts `Undo` restores only the 2 approved rows + `postUndoAxe` + focus survival.
   - `D20`: Checks ancestor `overflow: hidden`/`clip` and `text-overflow: ellipsis` clipping on `<code>`, checks `userSelect`/`pointerEvents`, and runs real `page.mouse` drag selection across `code.boundingBox()`.
   - `D27`: Verifies unpaused display advances within `3500 ms` before pausing, strips `HH:MM:SS` clocks, asserts keyboard `Pause` + `Next` + `3500 ms` settle, and tests `reducedMotion: 'reduce'` over `3500 ms` in an isolated context.
4. **Equalized Pass 2 & ablation completeness (`generate_e2.py`, `browser_tool.mjs`, `test_epoch2.py`)**: Equalized Pass 2 timeout (`300 s`) and `feedback.json` preamble across all Mode B arms, fixed greedy `.*</html>` extraction, summed all `usage` events, wrapped `inspect.js` evaluation in `try/catch`, stripped the orphan heuristic sentence from `noprobe` (`_must_replace` assertions), and verified `noprobe` parity and `browser_tool.mjs` probe isolation in `tests/test_epoch2.py`.
5. **Unambiguous blind review & threshold scoring (`epoch2.md`, `blind_e2.py`, `results_e2.py`, `summary_e2.py`)**: Filtered `blind_e2.py` to completed runs (`status == 0` with rendered JPGs), aligned `.key.json` naming, added per-rep + per-domain win share calculation (`>= 4/6` domains) and inter-judge disagreement to `results_e2.py`, added `G-MOTION`, `G-A11Y` focus/forced-colors, and `G-NET` to `summary_e2.py`, and froze exact promotion thresholds in `epoch2.md`. Note: `skills/formforge/scripts/inspect.js` itself was kept unchanged so Epoch 2 tests the exact packaged diagnostic under study; its known heuristic limits remain documented.
