# Report 08 — Runtime Skill Integration & Usage Traceability

Skill Entry Point: [`skills/formforge/SKILL.md`](../skills/formforge/SKILL.md) (`v2.0.0`) · Pipeline Spec: [`skills/formforge/references/reference-pipeline.md`](../skills/formforge/references/reference-pipeline.md)

## Runtime Integration Summary
Unlike `v1.1.0-rc.1` (which left `library/` as optional prose), Formforge `v2.0.0` enforces a mandatory 6-step pipeline inside `skills/formforge/SKILL.md`, [`craft.md`](../skills/formforge/commands/craft.md), and [`verify.md`](../skills/formforge/commands/verify.md):
1. Brief parsing & explicit UI inventory (only primitives the brief requires).
2. Deterministic reference retrieval via [`scripts/retrieve-references.py`](../scripts/retrieve-references.py) (or offline [`catalog-index.md`](../skills/formforge/references/catalog-index.md)).
3. Opening selected local `adapted/component.*` + `README.md` before coding.
4. Emitting `design-use-manifest.json` alongside working site source (with MIT notices preserved).
5. Multi-width Playwright (`360/768/1280/1440`) + `axe-core` + `inspect.js` + keyboard + reduced-motion + undefined-token checks via [`scripts/verify-site.mjs`](../scripts/verify-site.mjs).
6. Traceability validation via [`scripts/check-reference-usage.py`](../scripts/check-reference-usage.py), which **rejects comment-only ID claims** by asserting real structural/CSS signature presence (`test_usage_check_rejects_comment_only_claims` verified in `tests/test_catalog_and_usage.py`).

## Package Portability & Backward Compatibility
- Verified via `python3 scripts/validate.py --check` (`0 errors`) and `tests/test_validate.py` (`14/14` original `Portable` & `Evidence` tests passing untouched!).
- Zero relative markdown links escape `skills/formforge/`; offline standalone copies retain `catalog-index.md` + `reference-pipeline.md` without external runtime dependencies.

## Usage Audit Across Final Benchmarks (`iter-02` + Holdout `H1`)
All `7/7` generated sites (`T1`–`T6` + `H1`) pass `scripts/check-reference-usage.py` with `45` distinct approved catalog components actively integrated (`applied_in` synced inside each component's `metadata.json`).
