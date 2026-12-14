# Mandatory Reference-Driven Generation Pipeline

Every generated interface must resolve local approved components and visual design systems from the reference catalog before writing implementation code. Do not treat catalog lookup as optional research.

Authoritative upstream MIT archive: [Uiverse Galaxy](https://github.com/uiverse-io/galaxy) · Accessibility semantics: [W3C WAI-ARIA APG](https://www.w3.org/WAI/ARIA/apg/patterns/)

## 1. Six-Step Runtime Workflow

1. **Parse brief**: Identify site type, users, primary action, brand/explicit user constraints (preserve explicit choices such as palette or font pins), required devices, and interaction states.
2. **Build UI inventory & retrieve all candidates**: List only primitive and pattern families the brief genuinely needs. Retrieve and score candidates deterministically using `formforge select --project PATH --run ID` (backed by [the portable catalog index](catalog-index.md)), alongside matching visual direction, palette, typography, background, layout, and motion profiles.
3. **Inspect local reference BEFORE compiling**: Inspect the selected asset's `metadata.json`, `implementation/`, `provenance.json`, and fallback. Adapt its tokens cleanly through DTCG CSS tokens (`--ff-bg`, `--ff-surface`, `--ff-raised`, `--ff-text`, `--ff-muted`, `--ff-accent`, `--ff-accent-on`, `--ff-border`, `--ff-focus`).
4. **Compile real functional controls + traceability**: Wire working validation, toggles, dialogs, filters, recovery states, and keyboard contracts via `formforge compile`. Emit `build/usage.json` and preserve license notices in `NOTICE.txt`.
5. **Render & verify across canonical viewports**: Verify across the canonical viewports in [thresholds.json](../assets/policy/thresholds.json) (`[320, 390, 768, 1024, 1440]`) via `formforge audit --all` (using [measure.mjs](../scripts/lib/browser/measure.mjs)): zero overflow, zero console/page errors, `axe-core` critical/serious = 0, keyboard Tab progression + visible `:focus-visible`, `prefers-reduced-motion: reduce` safety, and interactive journey assertions.
6. **Hard QA & Persistent Gate**: Run `formforge audit --project PATH --run ID --all` and `formforge gate --project PATH --run ID`. Never claim a reference was used unless its selector/structure and hash are genuinely verified in rendered DOM.

## 2. `design-use-manifest.json` Contract

```json
{
  "brief_summary": "Short site summary",
  "visual_system": {
    "direction": "dir-product-led",
    "palette": "pal-technical-blue",
    "typography": "type-neo-grotesk",
    "background": "bg-dot-matrix",
    "layout": "lay-product-led-split",
    "motion": "mot-tab-indicator"
  },
  "components_used": [
    {
      "requirement": "Billing cycle segmented switcher",
      "reference_id": "cmp-tabs-segments-segmented",
      "opened_before_coding": true,
      "implementation_path": "index.html",
      "adaptation_notes": "Bound tokens and connected monthly/annual pricing updates",
      "license_notice_preserved": true,
      "verification_status": "PASS"
    }
  ]
}
```
