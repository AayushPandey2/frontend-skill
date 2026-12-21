# Runtime: Adaptive Two-Agent Orchestration & Convergence (`v6.0.0-rc.1`)

Role boundaries, structured communication contracts, adaptive convergence control, resource budgets, recovery, and human intervention rules preventing self-grading bias across implementation and review.

## Two-Agent Responsibilities

- **Agent A — Builder:** Understands requirements, plans and implements the site, edits scoped source files, runs local checks, responds to assigned critic issues, and applies approved refinements. Never self-certifies visual completion or transitions issues to `VERIFIED_RESOLVED`.
- **Agent B — Browser Critic:** Inspects the live running app, screenshots, and interactions; prioritizes evidence-backed findings; verifies whether claimed fixes actually resolved the issue. Never modifies production source files silently.
- **Adaptive Controller (`ff handoff`):** Coordinates both agents via explicit state transitions (`INITIALIZING`, `PLANNING`, `BUILDING`, `BROWSER_INSPECTION`, `CRITIQUE_PENDING`, `REFINEMENT`, `VERIFICATION`, `RECOVERY`, `CONVERGED`, `PARTIALLY_COMPLETE`, `QUALITY_BELOW_TARGET`, `BUDGET_EXHAUSTED`, `BLOCKED`, `REGRESSION_HALTED`).

## Communication Contracts & Issue Lifecycle

- **Critic Report (`enqueue`):** Requires `issueId`, `taskId`, `route`, `viewport`, `category`, `severity`, traceable `evidence`, `observed`, `expected`, `whyItMatters`, `suggestedCorrection`/`recommendedCorrection`, `verificationProcedure`, `relatedIssueIds`, and `confidence`/`uncertainty`. Compatible with `assets/schemas/issue.schema.json`. Duplicates merge by ID or fingerprint; reappearing `VERIFIED_RESOLVED` issues transition to `REOPENED`.
- **Builder Response (`resolve --actor builder`):** Requires `taskId`, `issueId`, `disposition` (`FIXED`, `PARTIALLY_FIXED`, `NOT_REPRODUCED`, `INTENTIONALLY_RETAINED`, `BLOCKED`, `NEEDS_CLARIFICATION`), `filesChanged`, `summary`, `verificationPerformed`, and `remainingConcerns`. Moves fixes to `READY_FOR_REVIEW`, never `VERIFIED_RESOLVED`.
- **Critic Verification (`resolve --actor critic`):** Requires independent `evidence` and `verdict` (`VERIFIED_RESOLVED`, `REOPENED`, `REJECTED`, `DEFERRED`, `BLOCKED`).
- **Lifecycle:** `OPEN -> ASSIGNED -> IN_PROGRESS -> READY_FOR_REVIEW -> VERIFIED_RESOLVED` (plus `REJECTED`, `REOPENED`, `DEFERRED`, `BLOCKED`), preserving full history.

## Adaptive Convergence, Plateau & Budgets

- **Decisions (`evaluate`):** `CONTINUE`, `CONVERGED`, `DIMINISHING_RETURNS`, `BUDGET_EXHAUSTED`, `REGRESSION_DETECTED`, `BLOCKED`, `NEEDS_HUMAN_DECISION`.
- **Plateau detection:** Uses configurable `windowSize`, `minMeaningfulImprovements`, `maxRepeatedIssueCycles`, and `haltOnOffsetRegressions` (no hardcoded universal aesthetic percentage). Small fixes resolving `BLOCKER`/`CRITICAL` issues are exempt from plateauing when zero regressions occur.
- **Resource budgets (`budget`):** Allocates `small-edit`/`bugfix`/`polish`/`audit` to `direct-focused` fast path and larger scopes to `two-agent-adaptive`. Reserves stage shares across `initialImplementation`, `independentInspection`, `criticalCorrections`, and `finalVerification` with safe reallocation and hard-limit enforcement. Unmeasurable provider dimensions (`modelInputTokens`, `modelOutputTokens`, `modelCalls`) are reported as `"UNAVAILABLE"`, never `0`.

## Context Reconstruction, Recovery & Human Control

- **Context packages:** `buildBuilderContextPackage` and `buildCriticContextPackage` pass only task-relevant scope, issues, decisions, and evidence—never full-repo dumps or credentials.
- **Patch safety:** Reuses alpha.6 `O_EXCL` locks, 5-class patchability (`DIRECT_TOKEN`/`DIRECT_CSS` eligible), `baseRevisionSha256` checks, pre-mutation checkpoints, and conflict-aware rollback.
- **Human intervention triggers:** Pause for `REQUIREMENTS_CONFLICT`, `DESIGN_DIRECTION_AMBIGUOUS`, `DESTRUCTIVE_ACTION`, `PATCH_SCOPE_EXCEEDED`, `WOULD_OVERWRITE_USER_CHANGES`, `BUDGET_INCREASE_REQUIRED`, or `MAJOR_RESOLUTION_UNCERTAIN`.
- **Execution modes:** Honestly reports `native-concurrent` (only when `nativeSubagents`, `independentContexts`, and `concurrentExecution` are all `AVAILABLE`), `native-sequential`, `sequential-fallback`, or `simulated-test`.

## Verification Honesty & Known Limitations

- Treat composite contact sheets strictly as overviews (`fullResolutionReview.required: true`).
- Never fabricate token counts, browser checks, concurrent execution, or autonomous visual judgment guarantees.
- `ff handoff` coordinates structured state and verification; live LLM reasoning depends on the host agent runtime supplying builder and critic turns.
