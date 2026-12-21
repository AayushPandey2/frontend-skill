# Formforge `v6.0.0-beta.4` — Independent Acceptance & Release Qualification Report

**Qualification Status:** **`CONDITIONALLY QUALIFIED`**  
**Independence Disclosure:** Two separate read-only review subagents (`Independent Adversarial Security Auditor` and `Independent Claims and Integrity Auditor`) performed code/claims/benchmark audits without modifying files, followed by fresh adversarial regression and real-Chromium acceptance tests. No external human participants or third-party blind visual evaluators were available.

---

## 1. Release Blocker Register (BLK-001 through BLK-014)

| ID | Severity | Subsystem | Root Cause Summary | Status |
| --- | --- | --- | --- | --- |
| `BLK-001` | High | `lib/core/paths.mjs` | `resolveInside` skipped `realpathSync` for nonexistent children under symlinked dirs / dangling symlinks; `ELOOP` threw raw error; `runDir` accepted `.` / `..`. | **FIXED & TESTED** |
| `BLK-002` | High | `lib/route/project-inspector.mjs` | Untrusted `package.json` `workspaces` allowed `../` traversal and crashed on non-string entries (`[123]`). | **FIXED & TESTED** |
| `BLK-003` | High | `lib/handoff/session.mjs` | `completeExecutionSession` blocked only exact lowercase `"builder"`, letting `"Builder"` / `"controller"` certify `CONVERGED`. | **FIXED & TESTED** |
| `BLK-004` | High | `lib/handoff/{recovery,session}.mjs` | Terminal/sealed sessions could be mutated by `enqueue`/`resolve`/`evaluate`/`budget`/`apply-patch` and resealed via `seal`. | **FIXED & TESTED** |
| `BLK-005` | High | `benchmarks/lib/evaluators.mjs` | Case-sensitive `ruleId.includes("overflow")` missed uppercase `RESPONSIVE_HORIZONTAL_OVERFLOW`, always reporting `overflowCount: 0`. | **FIXED & TESTED** |
| `BLK-006` | High | `benchmarks/lib/reporter.mjs` | Unescaped `width`, `height`, and refinement defect counts in `generateHtmlReport` (Stored XSS). | **FIXED & TESTED** |
| `BLK-007` | High | `benchmarks/lib/runner.mjs` | `--resume` skipped `configHash`/`evaluatorVersion`/`scoringVersion`/screenshot existence checks and dropped prior refinement/competitor entries. | **FIXED & TESTED** |
| `BLK-008` | Medium | `lib/core/errors.mjs` | Quoted secret bypass, $O(N^2)$ colon ReDoS in URL regex, unredacted values past `depth > 8`, missing `jwt`/`bearer`/`token`/`auth` keys. | **FIXED & TESTED** |
| `BLK-009` | Medium | `lib/handoff/session.mjs` | Unvalidated `checkpointId` path traversal on `resumeExecutionSession`. | **FIXED & TESTED** |
| `BLK-010` | Medium | `lib/handoff/session.mjs` | Resuming a session in `INITIALIZING` threw invalid transition `RECOVERY -> INITIALIZING`. | **FIXED & TESTED** |
| `BLK-011` | Medium | `lib/handoff/budget.mjs` | Unvalidated `stageRatios` allowed `NaN`, negative values, or sum `> 1`. | **FIXED & TESTED** |
| `BLK-012` | Medium | `lib/handoff/recovery.mjs` | Duplicate `proposal.targets` overwrote edits silently; `exactParityRequired: true` bypassed when parity screenshot was missing/incomparable. | **FIXED & TESTED** |
| `BLK-013` | Medium | `benchmarks/lib/scoring.mjs` | `typeof === "number"` accepted `NaN`; `|| 1` fabricated `evidenceCount: 1` when `0`. | **FIXED & TESTED** |
| `BLK-014` | Medium | Docs / Notices / Examples | Stale v5 deps & deleted `assets/kit/` + missing ISC/Lucide attribution in `THIRD_PARTY_NOTICES.md`; stale `npm ci` in `docs/development.md`; `logError` misattribution in `docs/architecture.md`; example DCL/load timings out of sync with `v6-beta2-summary.json`. | **FIXED & VERIFIED** |

*(Additional low-severity hardening applied: `design-doc.mjs` `maxFiles` directory recursion early-stop and `walkObj` depth cap `> 64`; `evaluators.mjs` `history.back()` `/index.html` alias restricted to `requiredRoutes[0] === "/"`.)*

---

## 2. Requirement-to-Evidence Traceability Matrix

| Domain | Requirement | Implementation | Verification Evidence | Status |
| --- | --- | --- | --- | --- |
| Core Runtime | Strict CLI, Envelope v1.1.0, zero deps, safe paths/symlinks, secret redaction | `ff.mjs`, `lib/core/*` | `test:alpha1`, `test:beta2`, `test:beta4`, `validate-repo` | **VERIFIED** |
| Creative Workflow | Route, extract, direction divergence, OKLCH/DTCG tokens, offline discovery, assets audit | `lib/{route,extract,direction,tokens,discover,assets}/*` | `test:alpha2`–`alpha4`, `test:routing` (60/60) | **VERIFIED** |
| Project Modification | Explicit scope, `O_EXCL` locks, pre-hash conflict check, rollback conflict preservation, duplicate-target block | `lib/handoff/{locks,protect,recovery}.mjs` | `test:alpha6`, `test:beta2`, `test:beta4` | **VERIFIED** |
| Browser Verification | Zero-dep CDP Chromium, responsive overflow/clipping, console/network errors, `history.back()`, `browserVersion` | `lib/verify/*`, `benchmarks/lib/evaluators.mjs` | `test:alpha5`, `test:beta1`, `test:beta2`, `test:beta4` | **VERIFIED** (Linux/Chrome 160 only) |
| Adaptive Execution | 14-state machine, strict `critic`-only completion, seal immutability, budget validation, checkpoint recovery | `lib/handoff/{state-machine,queue,budget,controller,session}.mjs` | `test:alpha7`, `test:beta4` | **VERIFIED** (simulated agent turns) |
| Benchmarking | 22-task registry, 8-case corpus, HTML XSS escaping, resume config/artifact checks, `NaN`-safe scoring | `benchmarks/lib/*`, `benchmarks/regression-corpus/*` | `test:beta1`, `test:beta2`, `test:beta4`, `v6-beta2-summary.json` | **VERIFIED** (`visualQuality` `UNAVAILABLE`) |
| Developer Experience | Tarball cold-start, `--help` examples, `--json=false` subcommand stripping, accurate docs & notices | `ff.mjs`, `docs/*`, `examples/*`, `THIRD_PARTY_NOTICES.md` | `test:beta3`, `smoke:install`, `check:release-readiness` | **VERIFIED** (`SIMULATED_COLD_START`) |

---

## 3. Qualification Gates (A–G)

| Gate | Status | Supporting Evidence / Caveat |
| --- | --- | --- |
| **Gate A — Installation** | **PASS (Linux only)** | `smoke:install` `23/23` immutable, `SIMULATED_COLD_START` passing. macOS/Windows/Node 18/20/22 `UNVERIFIED`. |
| **Gate B — Core functionality** | **PASS** | All 9 commands + 16 `ff handoff` subcommands verified; `validate-repo` passing; zero unresolved Critical/High defects. |
| **Gate C — Website quality** | **PARTIAL** | All 6 rendered contact sheets inspected qualitatively in real Chromium; functional/responsive/WCAG/perf checks pass. Numeric multimodal critic & blind comparisons `UNAVAILABLE`. |
| **Gate D — Project integrity** | **PASS** | `BLK-001`–`BLK-004`, `BLK-009`, `BLK-012` fixed and covered by adversarial regression tests. |
| **Gate E — Reliability** | **PASS** | Failure injection (`STATE_CORRUPT`, `BENCHMARK_MANIFEST_CORRUPT`, `BENCHMARK_RESUME_CONFIG_MISMATCH`, stale locks, `INITIALIZING` resume, `ELOOP`, missing browser) verified. |
| **Gate F — Documentation & packaging** | **PASS** | `BLK-014` resolved; valid `agentskills.io` `SKILL.md`; zero stray temp/fixture dirs; `THIRD_PARTY_NOTICES.md` updated. |
| **Gate G — Evidence integrity** | **PASS** | Simulated turns, `UNAVAILABLE` evaluators/competitors, and `UNVERIFIED` platforms explicitly disclosed; `v6-beta1`/`v6-beta2` baselines preserved untouched. |

**Final Qualification Decision:** **`CONDITIONALLY QUALIFIED`**  
All 14 verified High/Medium findings (`BLK-001`–`BLK-014`) are resolved with regression coverage. Qualification remains conditional on (1) cross-platform CI runs for macOS, Windows, and Node 18/20/22, (2) external human cold-start pilot feedback, and (3) external multimodal/blind competitor evaluation where APIs/tools exist.
