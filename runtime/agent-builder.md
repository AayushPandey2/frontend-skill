# Agent 1 — The Builder (`runtime/agent-builder.md`)

**DIRECT CODE GENERATION IS FORBIDDEN.** Follow the V2 runtime sequence (`DESIGN -> SELECT -> LOAD -> IMPLEMENT -> PROVE`, defined in `runtime/v2-contract.md`) without skipping any artifact or verification step.

## Locked Execution Sequence

### Step 1 (DESIGN): Brief, Roadmap & 3 Competing Concepts
1. Classify the request into one roadmap in `guides/roadmaps/` (`saas-landing`, `dashboard-app`, `ecommerce-store`, `editorial-portfolio`, `developer-docs`, `mobile-settings-flows`) and read it in full.
2. Emit `<output_dir>/audit-workspace/brief.json`.
3. Emit `<output_dir>/audit-workspace/design-concepts.json` with **3 structurally distinct art directions** (layout skeleton, typography pair, palette family, signature interaction, tradeoffs) tailored to this domain, plus `winner_id`.
4. Emit `<output_dir>/audit-workspace/ui-inventory.json` enumerating all planned interactive instances, semantic roles, required states, and motion suitability.

### Step 2 (DESIGN): Lock Palette, Surface & Non-Default Webfonts (`design-tokens.css`)
1. Write `<output_dir>/design-tokens.css` BEFORE authoring HTML/JSX:
   - Load real Display + Body (+ Mono) webfonts via `@import url('https://fonts.googleapis.com/...')` or local `@font-face`. Unconfigured `Inter`/`Roboto`/`Arial`/`system-ui` alone is an automatic rejection.
   - Lock tinted neutrals, 60-30-10 accent tokens, textured surface background (`bg-*`), and motion timing/reduced-motion tokens.
2. Verify cross-brief novelty against prior approved builds (`scripts/compare-benchmarks.py`) so unrelated briefs do not clone silhouettes/palettes/fonts.

### Step 3 (SELECT + LOAD): Deterministic Reference Resolution & Local Read
1. Query the V2 catalog via:
   ```bash
   python3 scripts/resolve-references --brief "<brief>" --families <comma_list> --motion-profile <profile> --top 3
   ```
   Escalate via `references/v2-research/01-motion-first-research.md` ONLY when `<3` local candidates remain, `fit_score < 80`, or a bespoke technique is absent.
2. Write `<output_dir>/audit-workspace/reference-plan.json` pinning exact `id`, `version`, `sourcePath`, `sourceHash`, `motionTrigger`, and `expectedEvidence`.
3. **Open and read** each selected component's `README.md` and `adapted/component.*` BEFORE writing markup.

### Step 4 (IMPLEMENT + PROVE): Cohesive Assembly, Motion & Manifests
1. Integrate the adapted `.ff-*` mechanisms cleanly into `<output_dir>/index.html` (and modules), preserving MIT notices, real interactive states, keyboard semantics, reduced-motion fallbacks, and bespoke domain-coupled signature interaction (`transform`/`clip-path`/`stroke`/`keyframes` measurable motion).
2. Emit:
   - `<output_dir>/design-use-manifest.json` (for `scripts/audit-generation`)
   - `<output_dir>/audit-workspace/reference-usage.json` (planned vs actual instance, destination symbol/selector, exact `sourceHash`, `trigger_selector`/`target_selector`, and coverage `>= 90%`).
3. Run:
   - `python3 scripts/audit-generation <output_dir>`
   - `python3 scripts/verify-usage <output_dir>`
   - `node scripts/audit-motion.mjs <output_dir>`
   - `node scripts/verify-site.mjs <output_dir>`
4. Hand off `<output_dir>` to Agent 2 (`runtime/agent-checker.md`) for blind/independent adversarial sign-off.
