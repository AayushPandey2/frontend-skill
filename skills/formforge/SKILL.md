---
name: formforge
description: Design, build, redesign, refine, or audit responsive websites and frontend systems with verified browser evidence. Use for /formforge commands or frontend UI briefs. Skip unrelated backend work.
license: MIT
compatibility: Requires Node.js >=22 and local Chromium for browser verification.
metadata:
  version: "5.0.0"
---

# Formforge

## TRIGGER ALARM
Run route resolution before creating, modifying, or reviewing any frontend interface.

## USE THIS WHEN
- Build, redesign, or refine websites, web applications, or reusable UI components.
- Audit rendered pages, accessibility, motion, provenance, and design tokens.

## DO NOT USE THIS WHEN
- Do not run on backend-only, infrastructure, or non-UI tasks.
- Do not modify the installed skill during ordinary website generation.

## PROCEDURE
1. Resolve intent and load budget via `node <skill>/scripts/formforge.mjs route --intent "<request>" --json`.
2. Read the single returned command guide and selected roadmap under `references/`.
3. Initialize or load `<project>/.formforge/` state; never store target artifacts inside the skill directory.
4. For new sites, generate Design DNA, distinct concepts, frozen inventory, and joint catalog selection before coding.
5. Query catalog items via `formforge catalog list`; load implementation files only for selected assets.
6. Compile or adapt into target source directories; keep rounded geometry on surfaced controls per `assets/policy/thresholds.json`.
7. Verify rendered output across canonical viewports in a real browser via `formforge audit`.
8. For existing repositories or CI checks without a browser, run `extract-design`, `critique`, and `detect --sarif`.

## VERIFICATION GATE
- Execute `node <skill>/scripts/formforge.mjs gate --project <path> --run <id> --json`.
- Require deterministic audit pass, complete usage proof, and review verification before acceptance.
- Report `BLOCKED` honestly when required browser or independent review evidence is unavailable.
- Read [contract](references/runtime/contract.md), [evidence](references/runtime/evidence.md), and [index](references/INDEX.md) as directed.
