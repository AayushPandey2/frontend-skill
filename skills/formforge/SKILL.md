---
name: formforge
description: Enforce motion-first, evidence-verified frontend design using site-type roadmaps, V2 component resolution, measurable motion traces, and two-agent verification. Use for /formforge commands, UI generation, UI critique, and frontend implementation. Skip unrelated work.
license: MIT
metadata:
  version: "3.3.0"
---

# Formforge V3 — Hard Design, Component & Deny-Policy Router

**DIRECT CODE GENERATION IS FORBIDDEN.** Execute `DESIGN -> SELECT -> LOAD -> IMPLEMENT -> PROVE -> DENY-GATE` ([V3 runtime contract](runtime/v2-contract.md), [44-rule strict deny policy](runtime/strict-design-deny-rules.json)) through the matching roadmap and two-agent pipeline before delivering any website or UI build.

For `/formforge <verb> [target]`, match the verb exactly in the [command index](commands/INDEX.md). Read that playbook and its required context before acting. Never turn arbitrary input into a path.

## Mandatory V3 Execution Pipeline

1. **Stage 1 — Classify & Design (`roadmaps/` + [Builder](runtime/agent-builder.md)):**
   - Route the brief to its exact site roadmap:
     - [SaaS Landing](roadmaps/saas-landing.md)
     - [Dashboard App](roadmaps/dashboard-app.md)
     - [E-Commerce Store](roadmaps/ecommerce-store.md)
     - [Editorial Portfolio](roadmaps/editorial-portfolio.md)
     - [Developer Docs](roadmaps/developer-docs.md)
     - [Mobile & Settings Flows](roadmaps/mobile-settings-flows.md)
   - Emit `audit-workspace/brief.json`, `design-concepts.json` (`>= 3` structurally distinct concepts for expressive/immersive briefs), and `ui-inventory.json` (100% of rendered interactive controls + regions, no omissions).
   - Lock non-default Display + Body (+ Mono) `@import`/`@font-face` typography, 60-30-10 tinted palette, and explicit planned `.ff-bg-*` surface layer in `design-tokens.css` FIRST.

2. **Stage 2 — Resolve & Load (`SELECT` + `LOAD`):**
   - Query `catalog/` via `python3 scripts/resolve-references --brief ... --families ... --top 3` (or [catalog index](references/catalog-index.md) in portable standalone installs where repo scripts are unavailable—label manual fallback honestly).
   - Emit `audit-workspace/reference-plan.json` and read each selected component's `README.md` and `adapted/` files BEFORE authoring UI code. Never swap planned references silently.

3. **Stage 3 — Implement & Prove (`IMPLEMENT` + `PROVE`):**
   - Build cohesive, semantic, styled code following [Agent 1 (Builder)](runtime/agent-builder.md), styling EVERY rendered button/control cleanly (no bare browser-default `<button>`/`<input>` or generic stock look), keeping `100%` verified eligible reference coverage in `audit-workspace/reference-usage.json`, and emitting `design-use-manifest.json` with `visual_system.background`.
   - Run automated checkout enforcement across all 5 widths (`320`, `390`, `768`, `1024`, `1440`) and copy `audit-results.json` to `motion-tests.json`:
     ```bash
     python3 scripts/audit-generation <output_dir>
     python3 scripts/verify-usage <output_dir>
     node scripts/audit-motion.mjs <output_dir>
     node scripts/verify-site.mjs <output_dir> --task-file <assertions.json> --task-id <site_id>
     ```

4. **Stage 4 — Independent Checker & 44-Rule Deny Policy (`DENY-GATE` + [Checker](runtime/agent-checker.md)):**
   - Run an independent `research` critic (with captured `desktop-1440.png` and `mobile-390.png`) to write `audit-workspace/review-report.json` (`mode: "INDEPENDENT"`, verified `evidence_paths`, score `>= 90/100`, originality `>= 17/20`, motion `>= 12/15` for expressive briefs).
   - Execute `python3 scripts/evaluate-deny-policy.py <output_dir> --run-id <run_id> --site-id <site_id> --cohort-signatures <signatures.json>` (against `runtime/strict-design-deny-rules.json`).
   - Only `decision: "ACCEPTED"` (zero `FAIL`, zero `BLOCKED`) may ship. Loop rejections up to 3 cycles.

## Local Skill Guides

- Portable catalog index: [catalog index](references/catalog-index.md)
- Reference pipeline details: [reference pipeline](references/reference-pipeline.md)
- Rubric & QA verification: [verification gates](references/verification-and-critique.md)
- Craft guides: [typography](references/fonts-and-type-systems.md), [components](references/components-and-buttons.md), [color & surfaces](references/color-and-surfaces.md), [layout](references/layout-and-css.md), [motion](references/motion-and-interactions.md), [accessibility](references/accessibility-engineering.md), [performance](references/performance-and-economy.md), [project records](knowledge/INDEX.md).
