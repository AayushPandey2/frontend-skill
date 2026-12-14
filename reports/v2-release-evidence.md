# FormForge V2 Release Evidence & Final Verification Handoff

**Date:** 2026-12-14  
**Branch:** `feat/formforge-v2`  
**Status:** **ACCEPTED** (all executable V2 gates, catalog integrity checks, negative enforcement tests, and independent blind proof audit pass; honest non-run disclosures below).

---

## 1. Catalog V2 Upgrade (`40` Static + `160` Animated = `200` Accepted)

- **Pre-V2 Causal Baseline ([v2-causal-diagnosis.md](./v2-causal-diagnosis.md)):** Only `23 / 200` components carried non-reduced-motion CSS (`177 / 200` lacked real CSS transitions/keyframes/transforms), `0 / 9` prior benchmark sites emitted V2 audit artifacts, and `3 / 9` reused identical blue dot-matrix palettes.
- **Post-V2 Catalog State ([references/manifest.json](../references/manifest.json)):**
  - Upgraded all `200` components across `20` families to exact **2 static + 8 animated** composition (`components_static: 40`, `components_animated: 160`, `components_accepted: 200`, `components_candidate: 0`, `components_rejected: 0`).
  - Added V2 metadata fields (`version`, `motion_class`, `motion_intensity`, `event_trigger`, `duration_ms`, `easing`, `interruption_safe`, `reduced_motion_path`, `fallback_path`, `version_hash`) enforced programmatically by [scripts/validate-catalog.py](../scripts/validate-catalog.py) and indexed by [scripts/build-index.py](../scripts/build-index.py).
  - Verified all `200 / 200` component previews in Chromium + `axe-core` via [scripts/verify-components.mjs](../scripts/verify-components.mjs) (`accepted: 200`, `failedOrPending: 0`).

---

## 2. V2 Runtime Contract, Executable Gates & Negative Tests

- **Runtime Contract & Skill Router:** [runtime/v2-contract.md](../runtime/v2-contract.md), [runtime/agent-builder.md](../runtime/agent-builder.md), [runtime/agent-checker.md](../runtime/agent-checker.md), and [skills/formforge/SKILL.md](../skills/formforge/SKILL.md) enforce `DESIGN -> SELECT -> LOAD -> IMPLEMENT -> PROVE`.
  - *Honest Boundary:* In standalone portable environments where repository scripts are unavailable, Markdown instructions act as advisory guidance and must be labeled manual fallback rather than automated enforcement.
- **Executable V2 Scripts:**
  - [scripts/resolve-references](../scripts/resolve-references) — deterministic candidate ranking (`top 3` per family, fit scoring, research escalation signal).
  - [scripts/audit-generation](../scripts/audit-generation) — roadmap quota, webfont loading, non-default typography, and local file checks.
  - [scripts/verify-usage](../scripts/verify-usage) — `audit-workspace/` completeness, `>= 3` distinct art-direction concepts, `sourceHash` validation, comment-stripped reachability check, animated CSS presence, and `>= 90%` verified eligible coverage.
  - [scripts/audit-motion.mjs](../scripts/audit-motion.mjs) — Playwright Chromium before/mid/settled trace capture, Web Animations API sampling, modal/click interruption checks, and `reducedMotion: 'reduce'` `0` running animations assertion.
  - [scripts/compare-benchmarks.py](../scripts/compare-benchmarks.py) — structural design signature extractor and `--fail-on-clone` novelty gate.
- **Negative Enforcement Proof ([tests/test_v2_enforcement.py](../tests/test_v2_enforcement.py)):** Verified mechanical non-zero rejection of (1) comment-only reference claims, (2) invalid component IDs, (3) stale/forged `sourceHash`, (4) `< 90%` coverage without approved exclusions, (5) no-op fake animated buttons in Chromium, and (6) cloned palette/layout/font signatures across unrelated briefs.

---

## 3. Live Master Prompt B Proof Build (`v2-motion-proof/`)

- **Brief & Architecture:** **Kōbō Acoustics** ([index.html](../benchmarks/results/v2-motion-proof/index.html), [design-tokens.css](../benchmarks/results/v2-motion-proof/design-tokens.css)), routed via [editorial-portfolio.md](../guides/roadmaps/editorial-portfolio.md) with `8 / 8` verified component instances (`100%` raw and adjusted coverage), warm travertine/terracotta/monochrome-grain tokens, `Fraunces` + `DM Sans` + `IBM Plex Mono`, and an interactive **Chamber Impulse & Baffle Sweep** signature explorer (`d: path(...)` smooth sine interpolation + louver rotation).
- **Redesign Trajectory ([checker-verdict.md](../benchmarks/results/v2-motion-proof/checker-verdict.md)):**
  - Round 0: **81 / 100 (`REJECTED`)** — blind critic exposed standing-wave cusp math bug, initial-vs-`updateWave(500)` mismatch, off-screen toast target, macro-cadence echo, and 360px wrapping blemishes.
  - Round 1: **92 / 100 (`ACCEPTED`)** — blind critic verified `Distinctiveness 18/20 >= 17`, `Interaction / Motion 14/15 >= 12`, `0` P1 defects, `7/7` animated instances passing `audit-motion.mjs`, and `core_overlap: 0.0` (`similarity: 0.068`) vs [post-fix-proof](../benchmarks/results/post-fix-proof/index.html), followed by final P2 polish (72-point smooth curve, `backdrop-filter: blur(8px)`, trigger focus return).

---

## 4. Exact Commands Verified (Post-Final Edit) & Honest Limitations

- **Verified Commands (`exit 0`):**
  - `python3 scripts/validate.py --check`
  - `python3 scripts/validate-catalog.py`
  - `python3 -m unittest discover -s tests -v` (`23/23` tests)
  - `python3 scripts/audit-generation benchmarks/results/v2-motion-proof`
  - `python3 scripts/verify-usage benchmarks/results/v2-motion-proof`
  - `node scripts/audit-motion.mjs benchmarks/results/v2-motion-proof`
  - `node scripts/verify-site.mjs benchmarks/results/v2-motion-proof`
  - `python3 scripts/compare-benchmarks.py --fail-on-clone benchmarks/results/post-fix-proof benchmarks/results/v2-motion-proof`
- **Not Run / Limitations (`UNAVAILABLE / NOT_RUN`):** Real-user field Core Web Vitals (`LCP`/`INP`/`CLS`), Lighthouse CLI audits, manual assistive-technology screen-reader passes (NVDA/VoiceOver), and automated scraping of login-walled or commercial showcase galleries.
