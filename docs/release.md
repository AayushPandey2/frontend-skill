# Release Verification & Readiness Protocol (`v6.0.0-rc.1`)

## Release-Readiness Gate Command

Run the 6-gate release-readiness checker after the verification matrix:

```bash
npm run check:release-readiness
```

[`tools/release-readiness.mjs`](../tools/release-readiness.mjs) checks:
1. **Functional readiness:** `tools/validate-repo.mjs` and `ff --version` match `package.json`.
2. **Quality readiness:** `benchmarks/regression-corpus/manifest.json` (`>= 8` cases), preserved [`v6-beta1-summary.json`](../benchmarks/baselines/v6-beta1-summary.json), and [`v6-beta2-summary.json`](../benchmarks/baselines/v6-beta2-summary.json).
3. **Compatibility readiness:** Reports verified host OS/Node runtime explicitly and lists unverified platforms/Node LTS lines.
4. **Security readiness:** Scans runtime/benchmark/tool directories for embedded credentials and verifies symlink, `runId`, secret-redaction, and `--url` credential guards.
5. **Documentation & examples readiness:** Confirms core docs and `examples/README.md` exist and match the current version.
6. **Release integrity:** Confirms aligned versions, valid `agentskills.io` `SKILL.md` frontmatter, zero stray temp files in `skills/formforge/`, and zero stray `.formforge/` dirs inside `benchmarks/fixtures/`.

## Honest Release Statuses

- `READY FOR RELEASE CANDIDATE REVIEW` — all 6 gates pass with zero blockers and zero caveats.
- `CONDITIONALLY READY FOR RELEASE CANDIDATE REVIEW` — zero blockers, with explicit caveats (e.g., unverified platforms, unavailable multimodal visual evaluation, unavailable external competitors, or simulated cold-start onboarding).
- `NOT READY` — one or more blockers failed.

## Publication Policy

Do **not** tag, publish to npm, or announce a public release without explicit maintainer authorization.
