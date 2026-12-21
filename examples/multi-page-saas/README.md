# Pilot D — Multi-Page SaaS Website (`mp-saas-website`)

- **Brief:** Build a connected 3-route SaaS website ("Relayline": `/`, `/pricing.html`, `/docs.html`) sharing consistent navigation, typography, and visual tokens across every route.
- **Source Fixture:** [`benchmarks/fixtures/mp-saas-website/`](../../benchmarks/fixtures/mp-saas-website/) *(controlled fixture; not live LLM output)*.
- **Command:** `node scripts/formforge.mjs benchmark run mp-saas-website --viewports full --json=false`
- **Observed Real-Chromium Results (`v6.0.0-beta.2`, `Chrome/160.0.8195.19`):**
  - `overallScore: 100/100` (`visualQuality`: `UNAVAILABLE`)
  - Routes: `3/3` passed (`/`, `/pricing.html`, `/docs.html`), `history.back()` verified (`true`)
  - Functional: `3/3` passed | Responsive: `6` viewports × `3` routes = `18` screenshots, `0` overflow, `0` clipped
  - Lab perf (`127.0.0.1`): `6,169 B`, `47 ms` DCL, `57.6 ms` load, `CLS: 0`, `3` resources, `0` console/network errors
- **Visual Inspection Critique (`contact-sheet.png`):**
  - Navigation (`Overview / Pricing / Docs`) stays clean and readable down to `320px`.
  - **Weakness:** Hero feels sparse on `1280px`–`1920px` desktop widths due to large empty right-hand and bottom whitespace.
- **Known Limitations:** Visual critic scoring is `UNAVAILABLE`; manual screen-reader testing is `NOT_PERFORMED`.
