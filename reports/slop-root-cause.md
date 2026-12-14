# FormForge Root-Cause Audit: AI-Slop, Ignored Components & Typography Collapse

**Audited Files:** [skills/formforge/SKILL.md](../skills/formforge/SKILL.md), [skills/formforge/references/reference-pipeline.md](../skills/formforge/references/reference-pipeline.md), [scripts/check-reference-usage.py](../scripts/check-reference-usage.py), [references/manifest.json](../references/manifest.json), and `references/visual/typography/*.json`.

---

## 1. Why `references/components/` Is Bypassed

1. **No family quota or minimum integration threshold:** [scripts/check-reference-usage.py](../scripts/check-reference-usage.py) (lines 20–66) only checks that `components_used` is non-empty and that declared `signature_selectors` appear somewhere in `combined_code`. An agent can declare **1 single selector** and bypass the remaining component families with `NATIVE_ORIGINAL` exceptions or unlogged `<button>` / `<input>` / `<div>` markup.
2. **No pre-code enforcement:** [skills/formforge/SKILL.md](../skills/formforge/SKILL.md) (lines 11–33) describes a 6-step pipeline in prose without forbidding direct HTML/CSS generation or gating completion on an independent adversarial audit.
3. **Self-grading loophole:** Without a separated Builder vs. Checker split, the same generation pass self-certifies `"verification_status": "PASS"` even when adapted controls are stripped down to bare boxes.

---

## 2. Why `SKILL.md` Allows Laziness & Skipping Architecture

1. **Missing site-type architectural router:** No `guides/roadmaps/` directory exists. SaaS landings, operational dashboards, e-commerce catalogs, editorial portfolios, developer docs, and mobile flows all hit the same generic prompt instructions, causing structural convergence onto repetitive `[Header -> Hero -> 3 Cards]` skeletons.
2. **Soft conditional routing:** Line 28 (`"Avoid listing the entire skill. Use one relevant path at a time and stop when the decision is settled."`) and lines 30–33 let the agent skip reading creative direction, typography, or component recipes once it thinks a decision is "settled."
3. **Missing executable `audit-generation` gate:** No script enforces that a generated build satisfies a roadmap's required component families, minimum integrated component count, loaded custom webfont pairings, and roadmap provenance.

---

## 3. Why Typography Defaults to System / Generic Fonts

1. **Visual catalog stacks are OS-only fallbacks:** Inspection of all 10 files in `references/visual/typography/` (e.g. [humanist-sans.json](../references/visual/typography/humanist-sans.json), [monospace-accent-sans.json](../references/visual/typography/monospace-accent-sans.json), [neo-grotesk.json](../references/visual/typography/neo-grotesk.json), [system-native.json](../references/visual/typography/system-native.json)) shows `"heading_family": "system-ui, -apple-system, ..."` or `"Arial"` with zero `@import` / `<link>` webfont declarations.
2. **No CSS font-loading verification:** Neither `scripts/check-reference-usage.py` nor `scripts/verify-site.mjs` previously rejected builds that omit real `@import` / `@font-face` / Google Font `<link>` rules or default to `Inter` / `Roboto` / `Arial` / `system-ui`.

---

## 4. Required Structural Fixes (Phases 2–6)

1. Create **6 mandatory site-type roadmaps** in `guides/roadmaps/` locking surface atmosphere, component family quotas, explicit non-default Display + Body + Mono `@import` font pairings, layout rhythm, and ordered build checklists.
2. Create **Two-Agent Contracts** in `runtime/agent-builder.md` (locked pre-code token + font + component read sequence) and `runtime/agent-checker.md` (5-gate adversarial audit + max-3 rejection loop emitting `reports/checker-verdict.md`).
3. Create executable **`scripts/audit-generation`** (plus `scripts/audit-generation.py` / wrapper) enforcing manifest presence, roadmap minimum component integration count, real non-default webfont loading & CSS application, and local component path existence.
4. Rewrite `skills/formforge/SKILL.md` as a **hard execution router** (preserving portable test invariants in [tests/test_validate.py](../tests/test_validate.py)) where direct code generation without the roadmap -> Builder -> `audit-generation` -> Checker loop is explicitly forbidden.
