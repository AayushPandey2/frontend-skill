# Mandatory Reference-Driven Generation Pipeline

Every generated interface must resolve local approved components and visual design systems from the reference catalog before writing implementation code. Do not treat catalog lookup as optional research.

Authoritative upstream MIT archive: [Uiverse Galaxy](https://github.com/uiverse-io/galaxy) · Accessibility semantics: [W3C WAI-ARIA APG](https://www.w3.org/WAI/ARIA/apg/patterns/)

## 1. Six-Step Runtime Workflow

1. **Parse brief**: Identify site type, users, primary action, brand/explicit user constraints (preserve explicit choices such as palette or font pins), required devices, and interaction states.
2. **Build UI inventory & retrieve top 3 candidates**: List only primitive families the brief genuinely needs. Retrieve candidates using `scripts/resolve-references` (when executing in the source checkout) or [the portable catalog index](catalog-index.md) (in standalone skill installs), alongside matching visual direction, palette, typography, background, layout, and motion profiles.
3. **Inspect local reference BEFORE coding**: Open the selected candidate's `adapted/component.html`, `adapted/component.css`, `adapted/component.js`, and `README.md` (or [catalog index](catalog-index.md) entry offline). Adapt its tokens cleanly to one coherent site system (`--ff-bg`, `--ff-surface`, `--ff-raised`, `--ff-text`, `--ff-muted`, `--ff-accent`, `--ff-accent-on`, `--ff-border`, `--ff-focus`). If unsuitable, document why and pick another candidate or native HTML element (`NATIVE_ORIGINAL` / `ORIGINAL_NATIVE_EXCEPTION`).
4. **Implement real functional controls + traceability**: Wire working validation, toggles, dialogs, filters, recovery states, and keyboard contracts. Emit `design-use-manifest.json` alongside the site source (preserving MIT license notices for any `UPSTREAM_MIT_ADAPTED` reference).
5. **Render & verify across viewports**: Test at `360`, `768`, `1280`, and `1440` CSS px (plus `320` when supported) with `scripts/verify-site.mjs` and the [browser probe](../scripts/inspect.js): zero overflow, zero console/page errors, `axe-core` critical/serious = 0, keyboard Tab progression + visible `:focus-visible`, `prefers-reduced-motion: reduce` safety, and interactive journey assertions.
6. **Hard QA & Usage Gate**: Run `scripts/audit-generation <siteDir>`, `scripts/verify-usage <siteDir>`, and `node scripts/audit-motion.mjs <siteDir>` when in checkout. Never claim a reference was used unless its selector/structure is genuinely present in non-comment site code.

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
