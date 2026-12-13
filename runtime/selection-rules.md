# Runtime Selection Rules

1. **Brief First**: Parse user domain, task, framework/stack, aesthetic preference, device density, and required interactive primitives before touching the catalog.
2. **UI Inventory Only**: List only UI primitive families the brief genuinely needs. Never force decorative sliders, tooltips, or badges just for coverage.
3. **Top-3 Scored Retrieval**: Query `scripts/retrieve-references.py` (or `skills/formforge/references/catalog-index.md` when offline/standalone) to retrieve top-3 `accepted` candidates per needed family plus coherent `design-direction`, `palette`, `typography`, `background`, `layout`, and `motion` IDs.
4. **Open Before Coding**: Read the chosen component's `adapted/component.html`, `adapted/component.css`, `adapted/component.js`, and `README.md` BEFORE implementing its code in the target site.
5. **Single Token Coherence**: Map every adopted component onto the active page's single `:root` palette and type tokens (`--ff-bg`, `--ff-surface`, `--ff-raised`, `--ff-text`, `--ff-muted`, `--ff-accent`, `--ff-accent-on`, `--ff-border`, `--ff-focus`).
6. **Honest Fallback**: If no catalog entry fits cleanly, reject candidates with explicit reason and record `ORIGINAL_NATIVE_EXCEPTION` in `design-use-manifest.json`.
