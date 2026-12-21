# Pilot A — Greenfield Marketing Website (`mkt-saas-landing`)

- **Brief:** Build a B2B operational telemetry SaaS landing page ("Pulsegrid") with clear hero hierarchy, flat pricing comparison, FAQ interactions, and zero horizontal overflow down to `320px`.
- **Source Fixture:** [`benchmarks/fixtures/mkt-saas-landing/`](../../benchmarks/fixtures/mkt-saas-landing/) *(controlled fixture; not live LLM output)*.
- **Workflow Commands:**
  ```bash
  node skills/formforge/scripts/ff.mjs doctor --project . --json=false
  node skills/formforge/scripts/ff.mjs route --intent "Build a brand new B2B SaaS marketing landing page with pricing and FAQ" --project . --json=false
  node skills/formforge/scripts/ff.mjs tokens generate --seed "#165c42" --project <tmp> --format all --json=false
  node scripts/formforge.mjs benchmark run mkt-saas-landing --viewports full --refinement --json=false
  ```
- **Observed Real-Chromium Results (`v6.0.0-beta.2`, `Chrome/160.0.8195.19`):**
  - `overallScore: 97.8/100` (`visualQuality`: `UNAVAILABLE`)
  - Functional: `3/3` passed (`0` timeouts) | Responsive: `6` viewports, `0` overflow, `0` clipped
  - Accessibility (automated WCAG 2.2): `0` contrast failures, `0` blockers (`manual testing: NOT_PERFORMED`)
  - Lab perf (`127.0.0.1`): `13,097 B`, `52.4 ms` DCL, `74 ms` load, `CLS: 0`, `3` resources
  - Refinement experiment (`alpha.6` `applyPatchTransaction` + `alpha.7` simulated-test agent turns): `28 → 0` defects, `77.8 → 97.8`, `CONVERGED`, regression halt verified.
- **Visual Inspection Critique (`contact-sheet.png`):**
  - Clean dark-green CTA contrast and crisp pricing card pairing across `320px`–`1920px`.
  - **Weakness:** Large empty right-half whitespace inside the hero band at `1280px`, `1440px`, and `1920px` (lacks a visual anchor such as a product telemetry preview).
- **Known Limitations:** `briefAdherence` scored `88.9/100` because `"observability"` appeared in `<title>` rather than `document.body.innerText`. Multimodal numeric visual scoring is `UNAVAILABLE`.
