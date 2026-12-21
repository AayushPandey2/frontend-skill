# Pilot B — Existing Project Redesign (Vite + React + CSS)

- **Brief:** Inspect an existing Vite + React + CSS workspace, extract existing CSS custom properties and components statically (without executing project code), classify the redesign workflow, and apply a scoped CSS token patch while preserving `src/App.jsx` and `package.json`.
- **Sample Project:** [`sample-project/`](sample-project/) (`package.json`, `index.html`, `src/App.jsx`, `src/styles.css`).
- **Workflow Commands:**
  ```bash
  node skills/formforge/scripts/ff.mjs extract --project examples/existing-redesign/sample-project --json=false
  node skills/formforge/scripts/ff.mjs route --intent "Redesign the visual hierarchy and color tokens of this Vite app" --project examples/existing-redesign/sample-project --json=false
  ```
- **Verification:** Exercised automatically inside [`tests/integration/beta3-pilots-and-frameworks.test.mjs`](../../tests/integration/beta3-pilots-and-frameworks.test.mjs) on an isolated copy (so `sample-project/` stays unmodified). Verifies:
  - Static extraction identifies React/Vite & CSS tokens without executing `npm` scripts.
  - `ff route` classifies `redesign` (not greenfield).
  - Scoped `applyPatchTransaction` updates CSS custom properties in `src/styles.css` and leaves `src/App.jsx` and `package.json` byte-identical.
- **Known Limitations:** Sample project is intentionally minimal (zero `node_modules` installed) to keep the repository lightweight. Native Vite dev-server hot reload is not started inside this offline unit/integration test.
