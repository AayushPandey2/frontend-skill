---
name: formforge
description: Enforce motion-first, evidence-verified frontend design using site-type roadmaps, V2 component resolution, measurable motion traces, and two-agent verification. Use for /formforge commands, UI generation, UI critique, and frontend implementation. Skip unrelated work.
license: MIT
metadata:
  version: "3.2.0"
---

# Formforge — Hard Design & Build Router

**DIRECT CODE GENERATION IS FORBIDDEN.** Execute `DESIGN -> SELECT -> LOAD -> IMPLEMENT -> PROVE` ([V2 runtime contract](runtime/v2-contract.md)) through the matching roadmap and two-agent pipeline before delivering any website or UI build.

For `/formforge <verb> [target]`, match the verb exactly in the [command index](commands/INDEX.md). Read that playbook and its required context before acting. Never turn arbitrary input into a path.

## Mandatory V2 Execution Pipeline

1. **Stage 1 — Classify & Design (`roadmaps/` + [Builder](runtime/agent-builder.md)):**
   - Route the brief to its exact site roadmap:
     - [SaaS Landing](roadmaps/saas-landing.md)
     - [Dashboard App](roadmaps/dashboard-app.md)
     - [E-Commerce Store](roadmaps/ecommerce-store.md)
     - [Editorial Portfolio](roadmaps/editorial-portfolio.md)
     - [Developer Docs](roadmaps/developer-docs.md)
     - [Mobile & Settings Flows](roadmaps/mobile-settings-flows.md)
   - Emit `audit-workspace/brief.json`, `design-concepts.json` (`>= 3` structurally distinct concepts for creative briefs), and `ui-inventory.json`.
   - Lock non-default Display + Body (+ Mono) `@import`/`@font-face` typography and palette/surface tokens in `design-tokens.css` FIRST.

2. **Stage 2 — Resolve & Load (`SELECT` + `LOAD`):**
   - Query `catalog/` via `python3 scripts/resolve-references --brief ... --families ... --top 3` (or [catalog index](references/catalog-index.md) in portable standalone installs where repo scripts are unavailable—label manual fallback honestly).
   - Emit `audit-workspace/reference-plan.json` and read each selected component's `README.md` + `adapted/` files BEFORE authoring UI code.

3. **Stage 3 — Implement & Prove (`IMPLEMENT` + `PROVE`):**
   - Build cohesive, interactive, accessible code following [Agent 1 (Builder)](runtime/agent-builder.md), emitting `design-use-manifest.json` and `audit-workspace/reference-usage.json` (`>= 90%` verified eligible coverage).
   - Run automated checkout enforcement:
     ```bash
     python3 scripts/audit-generation <output_dir>
     python3 scripts/verify-usage <output_dir>
     node scripts/audit-motion.mjs <output_dir>
     node scripts/verify-site.mjs <output_dir>
     ```

4. **Stage 4 — Independent Checker Sign-Off ([Checker](runtime/agent-checker.md)):**
   - Run Agent 2's 6-gate audit across component usage, measurable motion, typography, anti-slop craft, roadmap compliance, and accessibility.
   - Loop rejections cleanly up to 3 Builder -> Checker cycles until `VERDICT: PASS`. Never deliver an unverified or blocked build as passed.

## Local Skill Guides

- Portable catalog index: [catalog index](references/catalog-index.md)
- Reference pipeline details: [reference pipeline](references/reference-pipeline.md)
- Rubric & QA verification: [verification gates](references/verification-and-critique.md)
- Craft guides: [typography](references/fonts-and-type-systems.md), [components](references/components-and-buttons.md), [color & surfaces](references/color-and-surfaces.md), [layout](references/layout-and-css.md), [motion](references/motion-and-interactions.md), [accessibility](references/accessibility-engineering.md), [performance](references/performance-and-economy.md), [project records](knowledge/INDEX.md).
