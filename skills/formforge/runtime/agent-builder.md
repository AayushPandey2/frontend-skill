# Agent 1 — The Builder (`runtime/agent-builder.md`)

**DIRECT CODE GENERATION IS FORBIDDEN.** Follow the V3 runtime sequence (`DESIGN -> SELECT -> LOAD -> IMPLEMENT -> PROVE -> DENY-GATE`, defined in [v2-contract.md](v2-contract.md) and [strict-design-deny-rules.json](strict-design-deny-rules.json)) without skipping any artifact or verification step.

## Locked Execution Sequence

### Step 1 (DESIGN): Brief, Roadmap, Inventory & 3 Competing Concepts
1. Classify the request into one roadmap in `skills/formforge/roadmaps/` (`saas-landing`, `dashboard-app`, `ecommerce-store`, `editorial-portfolio`, `developer-docs`, `mobile-settings-flows`) and read it in full.
2. Emit `<output_dir>/audit-workspace/brief.json` including `planned_background` and `motion_profile`.
3. Emit `<output_dir>/audit-workspace/design-concepts.json` with **3 structurally distinct art directions** (layout skeleton, typography pair, palette family, signature interaction, tradeoffs) tailored to this domain, plus `winner_id` (`DES-001`, `DES-006`).
4. Emit `<output_dir>/audit-workspace/ui-inventory.json` enumerating **100%** of planned interactive instances, modals (`<dialog>`), tooltips, `<nav>` landmarks, `<form>` elements, semantic roles, and required states (`REF-007`).

### Step 2 (DESIGN): Lock Palette, Planned Surface & Non-Default Webfonts (`design-tokens.css`)
1. Write `<output_dir>/design-tokens.css` BEFORE authoring HTML/JSX:
   - Load real Display + Body (+ Mono) webfonts via `@import url(...)` or local `@font-face` (`DES-003`).
   - Style EVERY interactive `<button>`/`<input>`/control explicitly (zero unstyled UA controls `UI-001`), include clear `:focus-visible` states (`UI-004`), and bind `@media (prefers-reduced-motion: reduce)` (`MOT-005`).
   - Implement an explicit `.ff-bg-*` surface class matching `visual_system.background` in both CSS AND rendered DOM (`DES-004`).
2. Verify structural & aesthetic distinctiveness against recent builds (`cross-site-signatures.json`, `DES-006`).

### Step 3 (SELECT + LOAD): Deterministic Reference Resolution & Local Read
1. Query `catalog/` via `python3 scripts/resolve-references --brief "<brief>" --families <comma_list> --motion-profile <profile> --top 3`.
2. Write `<output_dir>/audit-workspace/reference-plan.json` pinning exact `id`, `version`, `sourcePath`, `sourceHash`, `motionTrigger`, and `expectedEvidence` (`REF-005`, `REF-006`).
3. **Open and read** each selected component's `README.md` and `adapted/component.*` under `catalog/components/` BEFORE writing markup.

### Step 4 (IMPLEMENT + PROVE): Cohesive Assembly, Motion & V3 Manifests
1. Integrate the adapted `.ff-*` mechanisms cleanly into DOM + CSS (`REF-002`, `REF-003`—never comment-only, never dead CSS, never dummy hidden padding widgets), preserving MIT notices, substantive behavior transfer (`transferred_mechanism`, `REF-004`), semantic elements (`UI-005`), and real interactive state feedback (`UI-004`, `FUNC-002`).
2. Emit `<output_dir>/design-use-manifest.json` (`visual_system.background` included) and `<output_dir>/audit-workspace/reference-usage.json` achieving **`100%` eligible verified coverage** (`REF-008`).
3. Run verification across `[320, 390, 768, 1024, 1440]` CSS px (`FUNC-004`) and generate `motion-tests.json`:
   ```bash
   python3 scripts/audit-generation <output_dir>
   python3 scripts/verify-usage <output_dir>
   node scripts/audit-motion.mjs <output_dir>
   cp <output_dir>/audit-workspace/audit-results.json <output_dir>/audit-workspace/motion-tests.json
   node scripts/verify-site.mjs <output_dir> --task-file <assertions.json> --task-id <site_id>
   ```
4. Hand off `<output_dir>` with `desktop-1440.png` and `mobile-390.png` to an independent Agent 2 (`runtime/agent-checker.md`) for adversarial sign-off and `scripts/evaluate-deny-policy.py`.
