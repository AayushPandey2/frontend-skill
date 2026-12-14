# Verification and critique

Record task scope, state, viewport and check result. Use PASS, FAIL, UNVERIFIED or NOT_APPLICABLE with evidence or the reason. Inspect actual outcomes before comparing screenshots. Fix blocked actions, lost data and inaccessible states first.

## Severity and batches

| Rank | Issue | Example |
| --- | --- | --- |
| P0 | Blocking accessibility or broken layout | Keyboard trap, obscured submit action, or clipped primary content |
| P1 | Functionality or hierarchy | Incorrect queue count, missing recovery, or unclear primary action |
| P2 | Consistency or token drift | Duplicate state colors or divergent component spacing |
| P3 | Optical polish | Misaligned icon, uneven letter spacing, or one-pixel seam |

Rank audit and critique findings P0 through P3. Record the file, viewport, state, evidence and proposed correction. For authorized implementation, fix all P0/P1 issues in one batch. Re-inspect the affected journeys at 320, 390, 768, 1024 and 1440 CSS pixels, then handle remaining in-scope P2/P3 work. Respect pinned aesthetic choices and keep accessibility checks active.

| Gate | Execute and record |
| --- | --- |
| G01 Requirements | Compare each requested deliverable and format with the diff and run applicable project checks. |
| G02 Functionality | Activate the changed controls by pointer and keyboard. Exercise success, empty, error and retry paths. |
| G03 Accessibility | Run the heading probe, tab the flow, measure foreground/background and check reduced motion and forced colors. |
| G04 Responsiveness | Run the overflow probe at narrow and wide widths and with long labels and 200% zoom. |
| G05 Security | Review changed URL, storage and output boundaries. Reject active markup in bundled SVG. |
| G06 Regression | Repeat the previous baseline flow and use relevant project tests for changed callers. |
| G07 Design fidelity | Compare representative states at actual size and apply the 12-item checklist. |
| G08 Evidence | Attach command output, screenshots or observations and mark unsupported claims UNVERIFIED. |

Use the project’s build, test and lint commands within scope. Missing tooling leaves the corresponding result UNVERIFIED. Check the console and inspect the accessibility tree in both resting and changed states. Compare visible labels with names including changing values. Keyboard-test focus after a row is removed, a panel collapses or a request fails.

## Inspect an actual state

With a browser console or page evaluation tool, review then evaluate [inspect.js](../scripts/inspect.js) as one expression. It returns viewport width, scroll excess in CSS pixels, focus, motion and a bounded list of suspect elements. Run it after content settles, again after changing state, and at each affected width. No installation or page mutation is needed. When script execution is unavailable, perform the checks manually.

- For page overflow, inspect the first offending ancestor and its computed track, minimum size and intrinsic ratio. Resize through the failing interval. Keep intentional scrolling inside a named region. Hiding page overflow can conceal clipped actions.
- For a name warning, inspect the accessibility tree after changing the value. Prefer native button text including the live amount. Preserve meaningful icon labels. The probe approximates text matching and cannot compute the accessible name or judge semantic equivalence.
- For a clipped heading, inspect line ends at enlarged text sizes. A parent can cut off a title even when the document fits. Check the nearest clipping boundary, grid minimum and available line length. Preserve intentional offscreen labels and retest after motion settles.
- For a split word, inspect the narrowest cell or control at actual size. Reallocate space or change the layout when letters stack. Preserve wrapping for long translations and intentional hyphenation. The heuristic covers short Latin letters and digits in leaf cells and buttons.
- For a clipped control, inspect the actual focus ring and try the longest translation. A truncated secondary label may be intentional. Confirm before changing it.
- Repeat the journey after each repair. A clean observation cannot prove accessibility, correct focus order, interaction outcomes or visual quality. Check contrast, keyboard access and the relevant project tests separately.

```css
:root { --focus: #1657B8; --surface: #FAF9F6; --ink: #111111; }
button:focus-visible { outline: 3px solid var(--focus); outline-offset: 3px; }
@media (forced-colors: active) { button:focus-visible { outline-color: Highlight; } }
```

## 12-item Anti-Slop Checklist

| Flag when | Correction |
| --- | --- |
| Inter is the default for every surface | Use the type roles specified by the brief or design system. |
| A purple-to-blue gradient appears without a brief or token role | Use the product accent or assign the gradient a concrete material role. |
| One card shell encloses another | Group inner items with spacing or dividers. |
| Every heading starts with an icon tile | Keep icons that carry navigation, recognition or status. |
| Gray text is placed on a colored fill without a verified token pair | Check the rendered foreground against the darkest and lightest applicable fill. |
| A heading descends by more than one level | Set levels by hierarchy and style size independently. |
| Async or data UI lacks an empty or error state | Exercise both states. Name the failure and provide a recovery action. |
| An icon or label visibly misses its optical axis at actual size | Compare its baseline or visual center and adjust by ±1px where needed. |
| Comparable or changing numbers shift the column | Apply `font-variant-numeric: tabular-nums` and check the chosen font. |
| Display copy uses straight quotation marks | Use curly quotes in prose and preserve literal characters in code and inputs. |
| Display copy uses three periods for an ellipsis | Use the ellipsis character (`…`). |
| A sticky header covers an anchor target | Set `scroll-margin-top` to clear the header and verify target focus. |

## Anchored 0–100 Score & Usage Gate

Score builds strictly on verified render, accessibility and interaction evidence: Usability/Functionality (25), Visual Quality/Coherence (20), Accessibility (20), Responsive Behavior across `360/768/1280/1440` (10), Maintainability (10), Performance/Motion (10), and Provenance/Traceability (5). Require `>=85`, zero critical failures, working keyboard/Escape/reduced-motion behavior, and `scripts/audit-generation` + `scripts/verify-usage` pass per [the reference pipeline](reference-pipeline.md). Label unavailable checks `NOT_RUN` or `UNVERIFIED`.

[Impeccable audit](https://github.com/pbakaus/impeccable/blob/main/skill/reference/audit.md) · [Vercel Web Interface Guidelines](https://vercel.com/design/guidelines) · [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
