---
name: formforge
description: Enforce zero-slop frontend design, site-type roadmaps, mandatory local component integration, deliberate webfont pairings, and two-agent Builder/Checker verification. Use for /formforge commands, UI generation, UI critique, and frontend implementation. Skip unrelated work.
license: MIT
metadata:
  version: "3.0.0"
---

# Formforge — Hard Design & Build Router

**DIRECT CODE GENERATION IS FORBIDDEN.** You MUST NOT write HTML, CSS, or JSX directly from a user prompt. Every UI build MUST execute the 4-stage pipeline below in strict order and pass both `scripts/audit-generation` and Agent 2's adversarial sign-off before delivery.

For `/formforge <verb> [target]`, match the verb exactly in the [command index](commands/INDEX.md). Read that playbook and its required context before acting. Never turn arbitrary input into a path.

## Mandatory Execution Flow (No Exceptions)

1. **Stage 1 — Classify & Lock Roadmap:**
   Route the request to the matching specification in `guides/roadmaps/` and read it in full:
   - `guides/roadmaps/saas-landing.md`
   - `guides/roadmaps/dashboard-app.md`
   - `guides/roadmaps/ecommerce-store.md`
   - `guides/roadmaps/editorial-portfolio.md`
   - `guides/roadmaps/developer-docs.md`
   - `guides/roadmaps/mobile-settings-flows.md`

2. **Stage 2 — Execute Agent 1 (The Builder):**
   Follow `runtime/agent-builder.md` strictly:
   - Lock palette, surface atmosphere, and an explicit non-default Display + Body (+ Mono) `@import` / `@font-face` pairing into `design-tokens.css` FIRST.
   - Retrieve and open local `adapted/` source + `README.md` from `references/manifest.json` / `references/components/` meeting every roadmap-required family and `min_components` quota.
   - Assemble cohesive interactive code (zero dead controls, `360px`/`768px`/`1280px`/`1440px` responsive, `prefers-reduced-motion`).
   - Emit `design-use-manifest.json` recording `roadmap`, `design_tokens_path`, `fonts`, and every component `source_path`.

3. **Stage 3 — Execute Automated Gate (`scripts/audit-generation` + Playwright):**
   ```bash
   python3 scripts/audit-generation <output_dir>
   node scripts/verify-site.mjs <output_dir>
   ```
   A non-zero exit code blocks handoff immediately. Fix all failures before Stage 4.

4. **Stage 4 — Execute Agent 2 (The Checker / Adversarial Critic):**
   Run `runtime/agent-checker.md` as an independent adversarial audit across all 5 gates (Component Usage, Typography, Anti-AI-Slop Visuals, Roadmap Compliance, Real Functionality & A11y).
   - If `VERDICT: REJECT`, write line-numbered defects to `reports/checker-verdict.md` and return to Stage 2.
   - Repeat up to 3 Builder -> Checker cycles until `VERDICT: PASS`. Never deliver an unapproved build.

## Reference Catalog & Supporting Domains

- Portable catalog index: [catalog index](references/catalog-index.md)
- Reference pipeline details: [reference pipeline](references/reference-pipeline.md)
- Rubric & QA verification: [verification gates](references/verification-and-critique.md)
- Craft guides: [typography](references/fonts-and-type-systems.md), [components](references/components-and-buttons.md), [color & surfaces](references/color-and-surfaces.md), [layout](references/layout-and-css.md), [motion](references/motion-and-interactions.md), [accessibility](references/accessibility-engineering.md), [performance](references/performance-and-economy.md), [project records](knowledge/INDEX.md).
