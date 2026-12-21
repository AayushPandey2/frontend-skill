# Formforge References Index

Progressive-disclosure map for Formforge `v6.0.0-rc.1`. Always run `ff route --intent "<request>" --project <dir>` first and read only the returned `initialReads` (typically 1 workflow + 1 register) before expanding to `conditionalReads`.

## Workflows (`references/workflows/`)

- [Build Workflow](workflows/build.md) — Greenfield sites, web apps, and reusable UI components with discovery, direction, tokens, and visual asset auditing.
- [Redesign Workflow](workflows/redesign.md) — Full-product or section visual/structural overhauls with extraction, brand preservation, direction, and asset auditing.
- [Refine Verbs](workflows/refine-verbs.md) — Targeted refinement passes using the 6 canonical verbs (`bolder`, `quieter`, `distill`, `harden`, `clarify`, `adapt`).
- [Audit Workflow](workflows/audit.md) — Read-only inspection, design critique, accessibility, and local asset manifest auditing without modifying source files.

## Surface Registers (`references/registers/`)

- [Persuasive Marketing](registers/persuasive-marketing.md) — Landing pages, launches, SaaS marketing, and conversion surfaces.
- [Operational Dense](registers/operational-dense.md) — Dashboards, admin consoles, telemetry, and high-density workbenches.
- [Editorial Read](registers/editorial-read.md) — Documentation, articles, journals, magazines, and long-form knowledge bases.
- [Expressive Showcase](registers/expressive-showcase.md) — Portfolios, studios, exhibitions, lookbooks, and art-directed interactive stories.
- [Transactional Commerce](registers/transactional-commerce.md) — Storefronts, product detail pages, carts, checkout, and booking flows.

## Craft Foundations (`references/craft/`)

- [Visual System](craft/visual-system.md) — Art direction, OKLCH/DTCG tokens, WCAG/APCA contrast, typography, background classes, wallpapers, and bundled fonts.
- [Interaction & Motion](craft/interaction-motion.md) — Component taxonomy (8 categories), semantic controls, state coverage, motion tiers (`tier-0`–`tier-3`), and reduced-motion contracts.
- [Engineering Quality](craft/engineering-quality.md) — WCAG 2.2 AA accessibility, responsive/mobile/RTL resilience, asset integrity, and transfer performance.

## Runtime & Governance (`references/runtime/`)

- [Runtime Contract](runtime/runtime-contract.md) — Envelope v1.1.0, exit codes (`0`–`4`), 9 implemented commands (16 `handoff` subcommands), durable state, and skill immutability.
- [Builder & Critic Separation](runtime/builder-critic.md) — Two-agent contracts, issue lifecycle, adaptive convergence, resource budgets, recovery, execution modes, and verification honesty.
