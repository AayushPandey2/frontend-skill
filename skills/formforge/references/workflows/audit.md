# Workflow: Audit

Read-only inspection, design critique, accessibility evaluation, and engineering quality review. **Never modify project source files during an audit.**

## When to Use

- Any request classified as `primaryIntent: "audit"` or carrying `readOnly: true` ("review", "critique", "diagnose", "check accessibility", "without modifying source files").

## Procedure

1. **Verify Environment & Scope:** Run `ff route --intent "<request>" --project <dir>` and confirm `readOnly: true`. Run `ff doctor --project <dir>` to check available local tooling and optional browser/media providers.
2. **Browser, Static, Direction, Token & Asset Inspection:** Run `ff verify --url <url> [--sarif]` (plus `--inspect [--target <selector>] [--overlays]` or `--contact-sheet` for targeted DOM/viewport evidence, or `--dir` / `--static-only`) for read-only DOM/interaction probe, responsive, WCAG/APCA, CDP font, perf, reference utilization, substance, copy, and SARIF 2.1.0 checks alongside `ff direction validate`, `ff tokens verify`, and `ff assets audit` without modifying project source files.
3. **Evaluate Against Craft Criteria:**
   - **Visual System:** Hierarchy, normative WCAG 2.2 AA contrast pairs (APCA advisory only), typography measure/scale, copy authenticity, and media provenance/licensing.
   - **Interaction & Motion:** Native semantic controls, focus-visible rings, keyboard operability, state coverage, and reduced-motion support.
   - **Engineering Quality:** WCAG 2.2 AA defects, horizontal overflow risks, touch target sizing, responsive variants, and bundle/asset bloat.
4. **Report Findings Honestly:**
   - Group findings by severity (`critical`, `major`, `minor`) with exact file paths, line numbers, affected selectors/components, and concrete remediation steps.
   - Explicitly distinguish **observed static/asset findings** from **unverified runtime/browser checks** (never claim live rendered contrast, visual layout, or `axe-core` passes without executing a real browser).
