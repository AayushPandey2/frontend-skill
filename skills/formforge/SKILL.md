---
name: formforge
version: "6.0.0-alpha.4"
description: Design, build, redesign, refine, or audit responsive websites, web apps, and UI components with progressive context loading and verifiable craft. Skip unrelated backend work.
license: MIT
compatibility: Node.js >=18.18.0
---

# Formforge (`v6.0.0-alpha.4`)

## First Action
Run `node <skill>/scripts/ff.mjs route --intent "<request>" --project <dir>` before designing, editing, or reviewing frontend UI.

## Progressive Disclosure
1. Read ONLY `contextPlan.initialReads` from `ff route` (1 workflow + 1 register under `references/`).
2. Load `contextPlan.conditionalReads` (`references/craft/*`, `references/runtime/*`) only when triggered.
3. Browse [References Index](references/INDEX.md) only for manual lookup.

## Available CLI Commands (`v6.0.0-alpha.4`)
- **Implemented (7):**
  - `ff doctor --project <dir>` — Check Node.js runtime, skill integrity, and optional browser/media providers.
  - `ff route --intent "<request>" --project <dir>` — Classify intent, scope, budget, register, and L2 reads.
  - `ff extract --project <dir>` — Statically extract tokens, typography, and components into `.formforge/extracted-design/DESIGN.md`.
  - `ff direction <compose|validate|diverge>` — Compose/validate design directions and check structural divergence.
  - `ff tokens <generate|verify>` — Generate OKLCH/DTCG/CSS/Tailwind v4 tokens and verify WCAG 2.2 AA/AAA + advisory APCA contrast.
  - `ff discover <list|get|search>` — Search local catalog patterns (BM25) and opt-in (`--live`) approved sources.
  - `ff assets audit --manifest <path> --project <dir>` — Audit binary formats, licenses, budgets, duplicates, and responsive variants.
- **Planned (exit `3`, `UNAVAILABLE_IN_MILESTONE`):** `verify` (`alpha.5`), `handoff` (`alpha.6`).

## Core Invariants
- **Skill Immutability:** Never write into `skills/formforge/`; store runtime state under `<project>/.formforge/`.
- **Read-Only Audits:** When `readOnly: true` or `primaryIntent: "audit"`, inspect and report without modifying source files.
- **Honest Verification:** Never claim unexecuted browser, visual, or provider passes. See [Runtime Contract](references/runtime/runtime-contract.md).
