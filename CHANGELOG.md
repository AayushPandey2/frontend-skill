# Changelog

## 5.0.0 — Formforge V5 Rebuild

- **Canonical Runtime (`M02`):** Consolidated skill runtime, schemas, policies, and progressive references solely under [`skills/formforge/`](skills/formforge/SKILL.md).
- **Catalog & License Provenance (`M03`, `M06`):** Migrated `300` legacy assets and added `29` creative/design-language assets (`329` total), preserving third-party MIT/ISC/Apache-2.0 notices in [`THIRD_PARTY_NOTICES.md`](skills/formforge/THIRD_PARTY_NOTICES.md).
- **Brief Intelligence, Design DNA & DTCG Tokens (`M04`):** Implemented brief normalization, domain classification, style knowledge graph, full-pool beam joint selection, and DTCG token alias/AA-contrast resolution.
- **Composition, IR & Adapters (`M05`, `V5.1`):** Added structural design IR, dependency closure validation, and browser-verified adapters across `vanilla`, `react`, `next`, `vue`, `svelte`, and `astro`.
- **Procedural, Genomes & Research (`M07`):** Added seeded PRNG procedural SVG/texture/pattern generators, semantic-preserving component genome evolution, and source provenance records.
- **28-Inspector Browser Harness (`M08`):** Replaced legacy verification scripts with 28 modular inspectors, PostCSS + computed DOM `>=4px` applicable corner checks, `100%` usage proof, and a 12-category mutation suite.
- **Persistent Cryptographic Gate & Standalone Packaging (`M09`):** Added SHA-256 run seals, Ed25519 independent review validation, live freshness hooks, and spaced-path standalone installation tests.
- **Tournaments, Perception, Originality & Scoped Surgery (`M10`):** Added prototype ranking, 7 deterministic perception analyzers, cohort diversity fingerprinting, and rollback-safe file surgery.
- **Learning Loop & Studio (`M11`, `M12`):** Added isolated project memory, bounded root-cause optimization (`10` max iterations / `3` stagnant stop), promotion gates, and optional local Studio (`studio/`).
- **Comparative Benchmarks & Parity Cleanup (`M13`):** Ported 44/44 legacy rule checks into `tests/regression/v3-parity.test.mjs`, relocated holdouts to `benchmarks/briefs/disclosed/`, fixed adapter/contrast/split-button issues surfaced by real rendered benchmarks, and removed duplicate root runtime directories.
