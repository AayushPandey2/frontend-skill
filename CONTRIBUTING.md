# Contributing to Formforge

## Development Rules

1. Place all skill runtime code, schemas, policy configs, and assets inside [`skills/formforge/`](skills/formforge/SKILL.md). Do not duplicate `engine/`, `policy/`, `kit/`, or `catalog/` at repository root.
2. Add numeric thresholds only to [`skills/formforge/assets/policy/quality-gates.json`](skills/formforge/assets/policy/quality-gates.json). Other modules must reference threshold keys dynamically.
3. Preserve third-party license notices and SHA-256 hashes for every catalog addition or update.
4. Keep procedural guides under [`skills/formforge/references/`](skills/formforge/references/INDEX.md) concise with the six canonical procedural headings.

## Verification Before Commit

```bash
npm run validate
npm test
```

Ensure `git diff --check` reports zero whitespace issues and no `.formforge/`, `dist/`, or `__pycache__/` artifacts are committed.
