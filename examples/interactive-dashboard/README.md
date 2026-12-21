# Pilot E — Interaction-Heavy Analytics Dashboard (`app-analytics-dashboard`)

- **Brief:** Build an operational telemetry dashboard ("SignalOps") with dark navigation sidebar, KPI summary cards, time-range selector, search filter, and sortable service latency table.
- **Source Fixture:** [`benchmarks/fixtures/app-analytics-dashboard/`](../../benchmarks/fixtures/app-analytics-dashboard/) *(controlled fixture; not live LLM output)*.
- **Command:** `node scripts/formforge.mjs benchmark run app-analytics-dashboard --viewports full --json=false`
- **Observed Real-Chromium Results (`v6.0.0-beta.2`, `Chrome/160.0.8195.19`):**
  - `overallScore: 97.8/100` (`visualQuality`: `UNAVAILABLE`)
  - Functional: `3/3` passed (including exact `innerHTML` verification for in-place `#sort-latency` row reordering)
  - Responsive: `6` viewports, `0` overflow, `0` clipped, `6` screenshots
  - Accessibility (automated WCAG 2.2): `0` contrast failures, `0` blockers (`manual testing: NOT_PERFORMED`)
  - Lab perf (`127.0.0.1`): `10,058 B`, `85.9 ms` DCL, `136.2 ms` load, `CLS: 0`, `3` resources
- **Visual Inspection Critique (`contact-sheet.png`):**
  - Cohesive dark sidebar + crisp light KPI surface and clear status pill hierarchy on desktop/laptop.
  - **Weakness:** At `320px` small-mobile width, table column density is tight; horizontal table scrolling works but card-stacked rows would read better on phones.
- **Known Limitations:** `briefAdherence` scored `88.9/100` because `"dashboard"` appeared in `<title>` rather than `document.body.innerText`.
