# Workflow: Audit

Read-only inspection, design critique, accessibility evaluation, and engineering quality review. **Never modify project source files during an audit.**

## When to Use

- Any request classified as `primaryIntent: "audit"` or carrying `readOnly: true` ("review", "critique", "diagnose", "check accessibility", "without modifying source files").

## Procedure

1. **Verify Environment & Scope:** Run `ff route --intent "<request>" --project <dir>` and confirm `readOnly: true`. Run `ff doctor --project <dir>` to check available local tooling and optional media providers (automated browser audit via `ff verify` is planned for `v6.0.0-alpha.5`).
2. **Static, Direction, Token & Asset Inspection:** Inspect source files, semantic HTML, ARIA attributes, breakpoints, and component states statically. Run read-only checks (`ff direction validate --input <file>`, `ff tokens verify --input <file>`, and `ff assets audit --manifest <path> --project <dir>`) without modifying source files; run `ff extract` only if writing to `.formforge/` is permitted.
3. **Evaluate Against Craft Criteria:**
   - **Visual System:** Hierarchy, normative WCAG 2.2 AA contrast pairs (APCA advisory only), typography measure/scale, copy authenticity, and media provenance/licensing.
   - **Interaction & Motion:** Native semantic controls, focus-visible rings, keyboard operability, state coverage, and reduced-motion support.
   - **Engineering Quality:** WCAG 2.2 AA defects, horizontal overflow risks, touch target sizing, responsive variants, and bundle/asset bloat.
4. **Report Findings Honestly:**
   - Group findings by severity (`critical`, `major`, `minor`) with exact file paths, line numbers, affected selectors/components, and concrete remediation steps.
   - Explicitly distinguish **observed static/asset findings** from **unverified runtime/browser checks** (never claim live rendered contrast, visual layout, or `axe-core` passes without executing a real browser).
