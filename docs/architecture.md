# Formforge V5 Architecture

## Layer Boundaries

1. **CLI & Hooks (`skills/formforge/scripts/`):** Public entrypoint [`formforge.mjs`](../skills/formforge/scripts/formforge.mjs) and thin hook adapter [`hook.mjs`](../skills/formforge/scripts/hook.mjs). Domain modules never import the CLI.
2. **Core (`scripts/lib/core/`):** Skill-root path resolution (`SKILL_ROOT`), traversal/symlink guards, typed exit codes (`0` OK, `1` Rule Failure, `2` Bad Args, `3` Blocked, `4` Internal), Ajv schema validation, deterministic hashing, and atomic I/O.
3. **Policy & Routing (`scripts/lib/policy/`, `scripts/lib/routing/`):** Read-only central registries backed by 14 JSON Schemas and 27 rules covering all 44 migrated legacy rules.
4. **Planning & Selection (`planning/`, `intelligence/`, `selection/`, `tokens/`):** Domain/archetype separation, Design DNA, style graph fusion, full non-truncated beam solver, and DTCG token resolution.
5. **Composition & Compilation (`composition/`, `compiler/`, `assets/kit/`):** Architecture-neutral IR compiled cleanly into supported `vanilla` and `react` targets without exposing `.formforge/`.
6. **Audit & Cryptographic Gate (`browser/`, `audit/`, `lifecycle/`, `review/`):** 28 modular inspectors across `[320, 390, 768, 1024, 1440]` widths, SHA-256 artifact sealing, Ed25519 review validation, and live hook freshness checks.
7. **Exploration, Surgery & Learning (`experimentation/`, `perception/`, `originality/`, `surgery/`, `learning/`):** Multi-prototype tournaments, deterministic geometry/salience heuristics, cohort diversity fingerprinting, protected file patching, and isolated `<project>/.formforge/memory/` learning logs.
8. **Optional Local Studio (`studio/`):** Consumes canonical catalog, token, and provenance APIs read-only without duplicating engine logic.
