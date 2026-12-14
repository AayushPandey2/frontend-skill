# FormForge V2 Runtime Contract (`DESIGN -> SELECT -> LOAD -> IMPLEMENT -> PROVE`)

**Enforcement Policy:** Host Markdown instructions alone are advisory unless backed by executable validation. Inside the repository checkout, V2 gates are enforced programmatically by `scripts/resolve-references`, `scripts/audit-generation`, `scripts/verify-usage`, `scripts/audit-motion.mjs`, `scripts/verify-site.mjs`, and `scripts/compare-benchmarks.py`. In standalone portable installs without checkout tooling, reviewers MUST apply the same checks manually and label automated checks `UNAVAILABLE / MANUAL_FALLBACK`.

---

## Mandatory Audit Workspace (`<output_dir>/audit-workspace/`)

These workspace JSON records govern generation and audit traceability and MUST NEVER be exposed in the public visitor UI.

1. **`brief.json`** — `brief_summary`, `domain`, `audience`, `motion_profile` (`quiet|product|expressive|immersive`), `roadmap`, `constraints`, `stack`, and explicit user pins (zero fabricated facts/testimonials/live counters).
2. **`design-concepts.json`** — At least **3 structurally distinct art directions** for expressive/creative briefs (`concepts[]` each with `id`, `visual_thesis`, `layout_skeleton`, `palette_family`, `typography_pair`, `signature_interaction`, `motion_profile`, `tradeoffs`, `selected`), plus `winner_id` and `selection_rationale`. Concepts MUST differ structurally (layout/type/interaction), not in color alone.
3. **`ui-inventory.json`** — `controls[]` enumerating every planned interactive primitive, layout region, and media widget (`instance`, `family`, `semantic_role`, `required_states`, `motion_suitability`, `applicable`). Reconciled against rendered DOM so forgotten/dead controls cannot escape checks.
4. **`reference-plan.json`** — Output/selections from `scripts/resolve-references` listing per-instance `candidates_considered` (`>=3` compatible IDs when available), `selected_id`, `version`, `sourcePath`, `sourceHash` (`version_hash`), `motionTrigger`, and `expectedEvidence` (or documented exception if non-applicable).
5. **`reference-usage.json`** — Output proving real integration:
   - `instances[]`: each mapped entry with `instance`, `reference_id`, `version`, `acquisition_type` (`direct|adapted|original`), `sourcePath`, `sourceHash`, `destination_file`, `destination_symbol` (CSS class / DOM id), `selector`, `motion_class`, `trigger_selector`, `target_selector`, `applicable`, `excluded`, `exclusion_reason`, and `test_id`.
   - Verified coverage target: **`>= 90%`** of eligible instances (`raw_coverage` and `adjusted_coverage` reported cleanly by `scripts/verify-usage`).
6. **`audit-results.json`** — Populated by `scripts/audit-motion.mjs`, `scripts/verify-site.mjs`, and Agent 2's independent review (`status`: `ACCEPTED | PARTIAL | BLOCKED | REJECTED`, motion trace measurements `before/mid/settled`, screenshots, rubric scores, and defects).

---

## Master Prompt B 100-Point Scoring Rubric

| Dimension | Max | Expressive Target |
| --- | ---: | ---: |
| Distinctiveness & brief-specific art direction | 20 | `>= 17` |
| Composition, hierarchy & typography | 20 | `>= 17` |
| Real interaction & motion craft | 15 | `>= 12` |
| Coherence & microcomponent detail | 10 | — |
| Task completion & content accuracy | 15 | — |
| Accessibility & responsive robustness | 10 | — |
| Performance & maintainability | 5 | — |
| Verified reference use & provenance | 5 | `5` |
| **Total Target** | **100** | **`>= 90` + Zero Hard Gate Failures** |
