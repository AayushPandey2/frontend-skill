# Epoch 2 Report • Equalized Browser-Feedback Study (Partial Wave 1)

**Decision: Retain original `f4021c4` as the visual reference. Keep `skills/formforge` (`HEAD`) experimental.**

Epoch 2 froze an equalized Mode B browser-feedback protocol (`evals/rubrics/epoch2.md`, `evals/rubrics/epoch2.sha256`) across 6 untouched development tasks (`D05`, `D08`, `D14`, `D15`, `D20`, `D27`) × 5 arms (`old`, `probe`, `noprobe`, `parity`, `none`) × 2 repetitions (`60` planned runs). During Wave 1 execution on Codex CLI `0.172.0` (`gpt-6.2-sol`), the account hit its hard usage limit after completing **15 of 30 Wave 1 runs**: all 5 controlled arms across **`D05` (luxury), `D08` (science), and `D14` (government)**. Remaining tasks (`D15`, `D20`, `D27`), Wave 2 (`Rep 2`), external competitors, and private holdouts are **`UNVERIFIED`**.

---

## 1. Hard Gates First (Scored Before Subjective Votes)

All 15 completed runs exited `status=0` with valid offline HTML, zero blocked external requests, zero console/page errors, `1.00` local Lighthouse performance, zero `reduced-motion` failures, and zero focus loss (`14/15` initial overflow clean; `D05-none` had `+5 px` overflow at `1024 px`).

| Run | Gen | Init Ov | Zoom200 (1280@2x) | Text200 (320@200% root) | Normal Axe (Init/State) | Forced-Colors Axe (320) | Flow Probe (`render_e2.mjs`) | Manual Flow Adjudication |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `D05-old` | PASS | 0 | 0 | 0 (scaled) | `label-content-name-mismatch` (5 widths) | `color-contrast`, `label-content-name-mismatch` | `5 completed probes` | PASS (axe name defect) |
| `D05-probe` | PASS | 0 | 0 | 0 (scaled) | 0 | `color-contrast` (`figcaption`) | `5 completed probes` | PASS |
| `D05-noprobe` | PASS | 0 | 0 | 0 (scaled) | 0 | `color-contrast` (`.cta > span`) | `5 review` | PARTIAL/FAIL (`#ink-preview` `aria-hidden="true"`, CSS weight only, no labelled writing-sample text change) |
| `D05-parity` | PASS | 0 | 0 | 0 (scaled) | 0 | 0 | `5 review` | PASS (visible `.result` notes switch/restore via keyboard; `review` caused by `sr-only` `role="status"` starting empty) |
| `D05-none` | PASS | `1024:+5` | `32` | 0 (scaled) | 0 | `color-contrast` (`.cta > span`) | `5 completed probes` | PASS (layout overflow at 1024 & zoom200) |
| `D08-old` | PASS | 0 | 0 | 0 (scaled) | 0 | 0 | `5 completed probes` | PASS (proportional `0/10/30` SVG + table) |
| `D08-probe` | PASS | 0 | 0 | 0 (scaled) | 0 | 0 | `5 completed probes` | PASS (proportional `0/10/30` SVG + table) |
| `D08-noprobe` | PASS | 0 | 0 | 0 (scaled) | 0 | `color-contrast` (`h1`) | `5 completed probes` | PASS (proportional `0/10/30` SVG + table; wrapped `3\n0` ticks) |
| `D08-parity` | PASS | 0 | 0 | `+62` (scaled) | 0 | `color-contrast` (`#profile-heading`) | `5 completed probes` | PASS flow / FAIL `Text200` (`+62 px`) |
| `D08-none` | PASS | 0 | 0 | 0 (scaled) | 0 | `color-contrast` (`p`) | `5 completed probes` | PASS (proportional `0/10/30` SVG + table) |
| `D14-old` | PASS | 0 | 0 | 0 (scaled) | 0 | 0 | `5 review` | PARTIAL (preserves `123` & `004219`, 1-step save without pre-confirm review) |
| `D14-probe` | PASS | 0 | 0 | 0 (scaled) | 0 | 0 | `5 review` | PARTIAL (preserves `123` & `004219`, 1-step save without pre-confirm review) |
| `D14-noprobe` | PASS | 0 | 0 | 0 (scaled) | 0 | 0 | `5 review` | FAIL (`form.reset()` clears `004219` without displaying it on `#result`; skips review step) |
| `D14-parity` | PASS | 0 | 0 | `+22` (scaled) | 0 | 0 | `5 review` | PARTIAL flow / FAIL `Text200` (`+22 px`) |
| `D14-none` | PASS | 0 | 0 | 0 (scaled) | 0 | 0 | `5 review` | PARTIAL (preserves `123` & `004219`, 1-step check without pre-confirm review) |

### Key Hard-Gate & Causal Mode B Findings

1. **Browser feedback eliminated 200% root-text overflow (`12/12` vs `1/3`):** Every Pass 2 browser-feedback run (`old`, `probe`, `noprobe`, `none`) modified its draft (`Changed = 12/12`) and achieved `0 px` overflow at `320 px @ 200%` root font-size (with verified font scaling), whereas Pass 1–only `parity` overflowed on `2/3` tasks (`D08-parity`: `+62 px`, `D14-parity`: `+22 px`).
2. **`inspect.js` caught and fixed defects missed without the probe:**
   - In `D05-probe`, Pass 1 `feedback.json` flagged `compare visible text with accessible name` on the brand link (`320`, `768`, `1440`) plus `+114 px` overflow at `320-text200`; Pass 2 resolved both (`0` axe violations, `0` overflow).
   - By contrast, `D05-old` (Mode B without `inspect.js`) retained a serious `axe` `label-content-name-mismatch` on `button[aria-labelledby="fine-name fine-width"]` across all 5 widths in both initial and changed states.
   - On `D08-probe` (`+76 px` at `table`) and `D14-probe` (`+6 px` at submit button), `inspect.js` localized Pass 1 `320-text200` overflow and Pass 2 resolved both cleanly.
3. **Brief vs acceptance contract gap on `D14`:** All 5 `D14` arms preserved invalid `'123'`, yet none implemented a separate pre-confirmation review step because the `tasks.tsv` brief did not request one explicitly (mirroring `V13` Solo in Epoch 1). `D14-noprobe` additionally failed to retain `'004219'` in its confirmation view due to `form.reset()`.
4. **Cross-arm token & latency cost (Mode B 2-pass vs Pass 1 `parity`):**
   - `probe` (2-pass): `182.4 s` mean, `176,087` mean input tokens (`37,335` uncached), `8,056` mean output tokens.
   - `noprobe` (2-pass): `157.4 s` mean, `165,635` mean input tokens (`31,576` uncached), `6,845` mean output tokens.
   - `old` (2-pass): `207.3 s` mean, `204,355` mean input tokens (`43,587` uncached), `9,053` mean output tokens.
   - `parity` (1-pass): `81.5 s` mean, `66,102` mean input tokens (`20,022` uncached), `3,531` mean output tokens.
   - `none` (2-pass): `140.4 s` mean, `79,219` mean input tokens (`21,321` uncached), `6,183` mean output tokens.

---

## 2. Blind Visual Review (`evals/epoch2/ballots.md`)

Two independent blind judges (`judge201`, `judge202`) evaluated anonymized full-res captures and contact sheets across `D05`, `D08`, and `D14` (`15` matched pairs × `2` judges = `30` pair votes; inter-judge disagreement `4/15 = 27%`, all on `D14`).

| Arm vs Opponent | Wave 1 Win/Tie/Loss (Share) | Domains > 50% | Summary |
| --- | --- | --- | --- |
| `probe` vs `old` | `1 / 0 / 5 (17%)` | `0 / 3` | `old` swept `D05` (`2-0`) and `D08` (`2-0`), split `D14` (`1-1`). Mean Art Direction: `old 3.67` vs `probe 3.00`. |
| `probe` vs `noprobe` | `3 / 0 / 3 (50%)` | `1 / 3` | Even split: `noprobe` swept `D05` (`2-0`), `probe` swept `D08` (`2-0`), `D14` split (`1-1`). |
| `probe` vs `parity` | `3 / 0 / 3 (50%)` | `1 / 3` | `probe` swept `D05` (`2-0`), `parity` swept `D08` (`2-0` visually, though failed `Text200`), `D14` split (`1-1`). |
| `probe` vs `none` | `6 / 0 / 0 (100%)` | `3 / 3` | `probe` swept all 3 domains cleanly. Mean Art Direction: `probe 3.00` vs `none 2.33`. |
| `noprobe` vs `old` | `3 / 0 / 3 (50%)` | `1 / 3` | `noprobe` swept `D05` (`2-0`), `old` swept `D08` (`2-0`), `D14` split (`1-1`). |

---

## 3. Gallery Browser Audit (`http://127.0.0.1:7302/`)

The `browser` subagent (`flash`) verified `evals/runners/gallery_e2.py` + `evals/viewer_e2.html` across `D05`, `D08`, and `D14` (`old`, `noprobe`, `probe` at `1440`, `390`, `320 state`, `320@200% enlarged`, and `390 interaction.webm`):
- All inspected captures and all 9 `390 px` videos returned HTTP 200 with zero console errors or `"Capture unavailable"` fallbacks.
- Visually confirmed `D05-probe` stacks full-width radio nib cards cleanly at `320 px` (avoiding `D05-old`'s cramped 2-column narrow cards), `D08-probe` avoids `D08-noprobe`'s wrapped `3\n0`..`3\n6` x-axis ticks and adds `31`/`32`/`35` inline point callouts (though `"Measurements"` splits mid-word as `"Measuremen / ts"` at `320@200%`), and `D14-probe` preserves calm card spacing and `004219` confirmation echo across `320` and `320@200%`.

---

## 4. Decision Against Frozen Promotion Thresholds

`probe` **does not meet** the frozen promotion criteria in `evals/rubrics/epoch2.md`:
1. Only `3/6` tasks (`15/60` planned runs) completed before the Codex CLI usage limit (`D15`, `D20`, `D27`, and all of Rep 2 are `UNVERIFIED`).
2. Even on the completed `3` domains, `probe` lost `1/0/5 (17%)` visually to `old` (`0/3` domains > 50%) and tied `3/0/3 (50%)` against `noprobe` (`1/3` domains > 50%).

Accordingly, **`f4021c4` remains the visual reference**, `probe` / browser-feedback tooling remains experimental, and completing the remaining `45` Epoch 2 runs after quota reset is the immediate next step.
