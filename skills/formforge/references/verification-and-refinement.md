# Verification, Severity, Self-Correction & Degradation

## 1. Verification Contract & Evidence Hierarchy

Match each claim to the evidence actually obtained. The kernel owns the lifecycle and authorization.
- **L0 — Unsupported assumption**: Never report as verified.
- **L1 — Static inspection**: Code/CSS/token review; cannot establish rendered quality.
- **L2 — Automated checks**: Build, typecheck, lint, unit/integration tests, static a11y.
- **L3 — Rendered inspection**: Live browser rendering, screenshots, DOM/computed styles.
- **L4 — Behavioral verification**: Real navigation, forms, keyboard flows, states, gestures.
- **L5 — Measured & independent**: Perf/a11y audits, regression comparisons, unanchored independent critique.

## 2. Severity, Root-Cause Remediation & Independent Critique

For recurring frontend failures, consult the [verification cases](../knowledge/verification-cases.md) to choose a reproduction and a neighboring regression check.

| Severity | Meaning | Action |
| :--- | :--- | :--- |
| **BLOCKER** | Won't start, primary flow broken, security/data-loss risk | Resolve or report explicitly before delivery |
| **MAJOR** | Mobile clipping, keyboard trap/unlabeled control, broken interaction, unmet core req | Prioritize before cosmetic fixes |
| **MODERATE** | Weak hierarchy, token drift, layout imbalance, avoidable complexity | Fix when in scope and materially beneficial |
| **MINOR** | Slight spacing/alignment/secondary type polish | Fix only if cheap; never extend loop |
| **PREFERENCE** | Subjective aesthetic alternative with no defect | Do not edit code automatically |

- **Temporary defect record**: `ID | Category | Severity | Target | Evidence | Actual vs. Expected | Root Cause | Fix | Verify | Status` (do not persist to skill files).
- **Correction loop**: Record a concrete defect and severity, diagnose its cause, apply the smallest effective authorized correction, and rerun invalidated checks. Check for shared regressions and record whether it resolved the defect. Consider a shared token fix only when shared impact is in scope.
- **Independent critique**: Optional on `PREMIUM`/`FLAGSHIP`; withhold generator's self-assessment to prevent anchoring; never claim independence if the same agent generated and critiqued.

## 3. Gates, Stopping Conditions, Economy & Degradation

- **Canonical gates**: Apply G01–G08 below. Performance, maintainability, originality and economy are quality dimensions unless explicit requirements bind them under G01.
- **Implementation, repair and optimization**: Stop when scope is addressed, applicable checks have been assessed, and further changes offer no material benefit. For optimization compare the relevant before/after evidence. If required evidence is missing, disclose it and avoid a verified-completion claim. Report known unresolved critical defects as blocked or incomplete.
- **Read-only and text deliverables**: Critique ends at actionable visual findings. Audit ends at scoped technical findings and evidence. Planning ends at a usable approach, exploration at distinct options with tradeoffs, documentation at the requested record, and explanation at an answer suited to the learner. Apply only relevant checks to each deliverable.
- **Verification economy**: Run targeted checks for local edits and broader regression checks for shared/critical changes; avoid duplicate captures of unchanged states or rerunning identical passing commands.
- **Degradation**: When browser, screenshot, test, or telemetry tools are unavailable, use the best static/build alternative, state unverified dimensions explicitly, and never fabricate evidence.

## 4. Canonical quality-gate contract

Statuses are exclusively `PASS`, `FAIL`, `UNVERIFIED`, `NOT_APPLICABLE`.
For every applicable gate: PASS requires evidence that the scoped condition holds;
FAIL means evidence contradicts it; UNVERIFIED means required evidence is missing.
NOT_APPLICABLE requires a recorded task-specific reason. Missing tools never imply PASS.
The responsible owner for every gate is this reference; specialized procedures are linked below.

| ID | Name / purpose | Applicability | Required evidence and passing condition | Failing condition | Procedure |
| --- | --- | --- | --- | --- | --- |
| G01 | Requirements | Every task | Requested deliverables compared with actual output; requirements met | Unmet requirement | Task brief |
| G02 | Functionality | Changed or audited behavior | Targeted tests or exercised flows work | Broken behavior | [functional-and-technical-audits.md](functional-and-technical-audits.md) |
| G03 | Accessibility | Affected or audited UI | Relevant semantic, keyboard, contrast and assistive checks meet scoped requirements | Accessibility defect | [accessibility-engineering.md](accessibility-engineering.md) |
| G04 | Responsiveness | Affected or audited layout | Representative widths and content stress checks preserve access | Clipping or inaccessible actions | [html-css-responsive.md](html-css-responsive.md) |
| G05 | Security | Affected or audited trust boundaries | Input, output, URL and secret handling reviewed and tested as needed | Unsafe handling | [performance-and-reliability.md](performance-and-reliability.md) |
| G06 | Regression prevention | Existing behavior affected | Targeted before/after checks preserve required behavior | Introduced regression | [functional-and-technical-audits.md](functional-and-technical-audits.md) |
| G07 | Design fidelity | Visual brief or established system | Rendered comparison with brief/tokens confirms fidelity | Material deviation | [visual-critique.md](visual-critique.md) |
| G08 | Evidence integrity | Every task | Claims trace to actual observations and limitations | Fabricated or misleading claim | Evidence hierarchy above |

For each gate, insufficient evidence leaves it UNVERIFIED; absence of its applicability
condition permits NOT_APPLICABLE with a reason (G01 and G08 always apply).
A textual critique does not require implementation tests. Escalate critical FAIL to
repair or an explicit blocked handoff; no score or exhausted refinement budget permits
claiming completion. Escalate UNVERIFIED to available verification or disclose the gap.
User requirements govern within safety constraints. Normalize rubric scores over applicable
points only; disclose excluded points and never count missing evidence as earned points.
