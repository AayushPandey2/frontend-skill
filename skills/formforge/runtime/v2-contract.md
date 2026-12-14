# FormForge V3 Runtime Contract (`DESIGN -> SELECT -> LOAD -> IMPLEMENT -> PROVE -> DENY-GATE`)

**Enforcement Policy:** Host Markdown instructions alone are advisory unless backed by executable validation against [strict-design-deny-rules.json](strict-design-deny-rules.json). Inside the repository checkout, V3 gates are enforced programmatically by `scripts/resolve-references`, `scripts/audit-generation`, `scripts/verify-usage`, `scripts/audit-motion.mjs`, `scripts/verify-site.mjs` (`[320, 390, 768, 1024, 1440]`), and `scripts/evaluate-deny-policy.py`. In standalone portable installs without checkout tooling, reviewers MUST apply the exact 44 rules manually and label automated checks `UNAVAILABLE / MANUAL_FALLBACK`.

---

## Mandatory Audit Workspace (`<output_dir>/audit-workspace/`)

These workspace JSON records govern generation and audit traceability and MUST NEVER be exposed in the public visitor UI.

1. **`brief.json`** — `brief_summary`, `domain`, `audience`, `motion_profile` (`quiet|product|expressive|immersive`), `roadmap`, `planned_background`, `constraints`, `stack`, and explicit user pins (zero fabricated facts/testimonials/live counters).
2. **`design-concepts.json`** — At least **3 structurally distinct art directions** for expressive/creative briefs (`concepts[]` each with `id`, `visual_thesis`, `layout_skeleton`, `palette_family`, `typography_pair`, `signature_interaction`, `motion_profile`, `tradeoffs`, `selected`), plus `winner_id` and `selection_rationale`. Concepts MUST differ structurally (layout/type/interaction), not in color alone, and avoid cloning prior sites (`DES-006`).
3. **`ui-inventory.json`** — `controls[]` enumerating **100%** of planned interactive primitives, nav landmarks, modals/dialogs, tooltips/popovers, forms, layout regions, and media widgets (`instance`, `family`, `semantic_role`, `selector`, `required_states`, `motion_suitability`, `applicable`). Omitted DOM widgets fail `REF-007`.
4. **`reference-plan.json`** — Output/selections from `scripts/resolve-references` listing per-instance `candidates_considered` (`>=3` compatible IDs when available), `selected_id`, `version`, `sourcePath`, `sourceHash` (`version_hash`), `motionTrigger`, and `expectedEvidence` (or documented replacement rationale if changed; never silent fallback `REF-006`).
5. **`reference-usage.json`** — Output proving real integration:
   - `instances[]`: each mapped entry with `instance`, `reference_id`, `version`, `acquisition_type` (`direct|adapted|original`), `transferred_mechanism` (substantive mechanism, never `"recolor-only"` `REF-004`), `sourcePath`, `sourceHash`, `destination_file`, `destination_symbol` (DOM class present in reachable HTML AND CSS—never comments only `REF-002`/`REF-003`), `selector`, `motion_class`, `trigger_selector`, `target_selector`, `applicable`, `excluded`, `exclusion_reason`, and `test_id`.
   - Verified coverage target: **`100%`** of eligible instances (`REF-008`), with zero dummy/hidden padding nodes (`REF-003`).
6. **`motion-tests.json` & `audit-results.json`** — Populated by `scripts/audit-motion.mjs` (capturing `before/mid/settled` Playwright traces, `moved: true` deltas, and `0` running animations under `prefers-reduced-motion: reduce`), plus `verify-report.json` across `320`, `390`, `768`, `1024`, `1440`.
7. **`review-report.json` & `deny-results.json`** — Structured output from an independent `research` subagent critic (`assessor`, `mode: "INDEPENDENT"`, `claimed_independent: true`, resolving `evidence_paths` including `desktop-1440.png` and `mobile-390.png`, dimension scores, originality `>= 17/20`, motion `>= 12/15`, `total_score >= 90`) and `scripts/evaluate-deny-policy.py` emitting `decision: "ACCEPTED"` across all 44 rules.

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
