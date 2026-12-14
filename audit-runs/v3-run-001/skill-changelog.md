# Formforge Skill V3 Upgrade Changelog (`v3.2.0` -> `v3.3.0`)

**Run ID:** `v3-run-001`  
**Branch:** `feat/formforge-v3` (from baseline commit `4754eb2`)  
**Policy Reference:** [strict-design-deny-rules.json](../../skills/formforge/runtime/strict-design-deny-rules.json) (`policy_id: "frontend-design-v3-deny"`, `version: "3.0.0"`)

## Summary of Contract & Gate Changes

1. **Added 44-Rule Executable Deny Policy (`scripts/evaluate-deny-policy.py` & `skills/formforge/runtime/strict-design-deny-rules.json`):**
   - Replaced prose-only anti-slop guidelines with a fail-closed evaluator checking `REF-001..008`, `UI-001..006`, `DES-001..008`, `MOT-001..007`, `FUNC-001..005`, and `AUD-001..010`.
   - Raised required eligible component coverage from `>= 90%` (`v2`) to **`100%`** (`REF-008`), requiring `NOT_APPLICABLE` (never fake `100%`) when eligible instances equal zero.
   - Blocked unstyled classless `<button>`/`<input>` controls (`UI-001`), comment-only or unused CSS classes (`REF-002`/`REF-003`), omitted DOM `<nav>`/`<dialog>`/`<form>`/`tooltip` widgets (`REF-007`), missing `visual_system.background` in DOM+CSS (`DES-004`), self-review masquerading as independent review (`AUD-003`), and cross-site hero/palette/typography cloning (`DES-006`).

2. **Expanded Responsive & Interactive Verification (`scripts/verify-site.mjs`):**
   - Expanded checked viewports from `[360, 768, 1280, 1440]` to **`[320, 390, 768, 1024, 1440]`** (`FUNC-004`) and updated mobile screenshot output to `mobile-390.png`.
   - Preserved `verify-report.json` structured counts for overflow, console/page errors, `axe-core`, keyboard Tab focus, and `reducedMotion`.

3. **Hardened Skill Router & Agent Contracts (`skills/formforge/SKILL.md`, `runtime/v2-contract.md`, `runtime/agent-builder.md`, `runtime/agent-checker.md`):**
   - Mandated `review-report.json` produced by an independent `research` subagent with concrete `evidence_paths` (`desktop-1440.png`, `mobile-390.png`, `verify-report.json`).
   - Added deterministic `DENY-GATE` final stage executing `scripts/evaluate-deny-policy.py` with zero waived hard gates (`AUD-009`).
   - Verified `python3 scripts/validate.py --check` (`Portable` + `RepositoryIntegrity`) remains green with clean self-contained bundle links.
