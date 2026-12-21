/**
 * Adaptive convergence controller, plateau detection, execution mode honesty,
 * and human-intervention gating for Formforge v6.0.0-alpha.7.
 *
 * - Zero third-party dependencies (Node.js >=18.18.0 built-ins + lib/core/* only).
 * - Never replaces multimodal visual judgment with a fake numeric aesthetic score.
 * - Uses structured critic assessments, issue queue state, verification evidence,
 *   and measurable resource budgets.
 */
import path from "node:path";
import { badArgs } from "../core/errors.mjs";
import { readJson } from "../core/io.mjs";
import { POLICY_ROOT } from "../core/paths.mjs";
import { detectHostCapabilities } from "../doctor/env-check.mjs";
import { EXECUTION_STATES } from "./state-machine.mjs";
import { ISSUE_LIFECYCLE_STATES, summarizeIssueQueue } from "./queue.mjs";
import { checkBudgetStatus } from "./budget.mjs";

export const DECISION_OUTCOMES = Object.freeze({
  CONTINUE: "CONTINUE",
  CONVERGED: "CONVERGED",
  DIMINISHING_RETURNS: "DIMINISHING_RETURNS",
  BUDGET_EXHAUSTED: "BUDGET_EXHAUSTED",
  REGRESSION_DETECTED: "REGRESSION_DETECTED",
  BLOCKED: "BLOCKED",
  NEEDS_HUMAN_DECISION: "NEEDS_HUMAN_DECISION",
});

export const EXECUTION_MODES = Object.freeze({
  NATIVE_CONCURRENT: "native-concurrent",
  NATIVE_SEQUENTIAL: "native-sequential",
  SEQUENTIAL_FALLBACK: "sequential-fallback",
  SIMULATED_TEST: "simulated-test",
});

export const HUMAN_INTERVENTION_TRIGGERS = Object.freeze({
  REQUIREMENTS_CONFLICT: "REQUIREMENTS_CONFLICT",
  DESIGN_DIRECTION_AMBIGUOUS: "DESIGN_DIRECTION_AMBIGUOUS",
  DESTRUCTIVE_ACTION: "DESTRUCTIVE_ACTION",
  PATCH_SCOPE_EXCEEDED: "PATCH_SCOPE_EXCEEDED",
  WOULD_OVERWRITE_USER_CHANGES: "WOULD_OVERWRITE_USER_CHANGES",
  BUDGET_INCREASE_REQUIRED: "BUDGET_INCREASE_REQUIRED",
  MAJOR_RESOLUTION_UNCERTAIN: "MAJOR_RESOLUTION_UNCERTAIN",
});

export const EVALUATION_DIMENSIONS = Object.freeze([
  "visualHierarchy",
  "typography",
  "layoutComposition",
  "assetSelection",
  "responsiveBehavior",
  "functionalCorrectness",
  "accessibility",
  "performance",
]);

export const DIMENSION_VERDICTS = Object.freeze({
  IMPROVED: "IMPROVED",
  UNCHANGED: "UNCHANGED",
  REGRESSED: "REGRESSED",
  NOT_EVALUATED: "NOT_EVALUATED",
  AMBIGUOUS: "AMBIGUOUS",
});

export const DEFAULT_PLATEAU_CONFIG = Object.freeze({
  windowSize: 2,
  minMeaningfulImprovements: 1,
  maxRepeatedIssueCycles: 2,
  haltOnOffsetRegressions: true,
});

const HUMAN_TRIGGER_SET = new Set(Object.values(HUMAN_INTERVENTION_TRIGGERS));
const DIMENSION_VERDICT_SET = new Set(Object.values(DIMENSION_VERDICTS));
const EXECUTION_MODE_SET = new Set(Object.values(EXECUTION_MODES));

function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function loadPolicyPlateauDefaults() {
  try {
    const qg = readJson(path.join(POLICY_ROOT, "quality-gates.json"));
    const p = qg?.adaptiveExecution?.plateau;
    if (isPlainObject(p)) {
      return {
        windowSize:
          Number.isInteger(p.windowSize) && p.windowSize >= 2
            ? p.windowSize
            : DEFAULT_PLATEAU_CONFIG.windowSize,
        minMeaningfulImprovements:
          Number.isInteger(p.minMeaningfulImprovements) && p.minMeaningfulImprovements >= 1
            ? p.minMeaningfulImprovements
            : DEFAULT_PLATEAU_CONFIG.minMeaningfulImprovements,
        maxRepeatedIssueCycles:
          Number.isInteger(p.maxRepeatedIssueCycles) && p.maxRepeatedIssueCycles >= 1
            ? p.maxRepeatedIssueCycles
            : DEFAULT_PLATEAU_CONFIG.maxRepeatedIssueCycles,
        haltOnOffsetRegressions:
          typeof p.haltOnOffsetRegressions === "boolean"
            ? p.haltOnOffsetRegressions
            : DEFAULT_PLATEAU_CONFIG.haltOnOffsetRegressions,
      };
    }
  } catch {
    // Fall back to defaults
  }
  return { ...DEFAULT_PLATEAU_CONFIG };
}

/**
 * Normalize plateau configuration with validation.
 */
export function resolvePlateauConfig(override = null) {
  const base = loadPolicyPlateauDefaults();
  if (!override) return base;
  if (!isPlainObject(override)) {
    throw badArgs("plateauConfig must be a plain object");
  }
  const merged = { ...base, ...override };
  if (!Number.isInteger(merged.windowSize) || merged.windowSize < 2) {
    throw badArgs("plateauConfig.windowSize must be an integer >= 2", { windowSize: merged.windowSize });
  }
  if (!Number.isInteger(merged.minMeaningfulImprovements) || merged.minMeaningfulImprovements < 1) {
    throw badArgs("plateauConfig.minMeaningfulImprovements must be an integer >= 1", {
      minMeaningfulImprovements: merged.minMeaningfulImprovements,
    });
  }
  if (!Number.isInteger(merged.maxRepeatedIssueCycles) || merged.maxRepeatedIssueCycles < 1) {
    throw badArgs("plateauConfig.maxRepeatedIssueCycles must be an integer >= 1", {
      maxRepeatedIssueCycles: merged.maxRepeatedIssueCycles,
    });
  }
  if (typeof merged.haltOnOffsetRegressions !== "boolean") {
    throw badArgs("plateauConfig.haltOnOffsetRegressions must be a boolean");
  }
  return merged;
}

/**
 * Detect actual host agent coordination mode honestly.
 * NEVER claims `native-concurrent` unless native subagents, independent contexts,
 * and concurrent execution are ALL declared/verified AVAILABLE.
 */
export function detectExecutionMode({
  env = process.env,
  requestedMode = null,
  hostCapabilities = null,
} = {}) {
  if (requestedMode !== null && requestedMode !== undefined && !EXECUTION_MODE_SET.has(requestedMode)) {
    throw badArgs(
      `Invalid executionMode "${String(requestedMode)}". Expected one of: ${Object.values(EXECUTION_MODES).join(", ")}.`,
      { requestedMode },
    );
  }

  if (requestedMode === EXECUTION_MODES.SIMULATED_TEST) {
    return {
      mode: EXECUTION_MODES.SIMULATED_TEST,
      concurrentAgentsExecuted: false,
      simulated: true,
      downgradedFromRequested: false,
      warning: "Running in explicit simulated-test mode; agents are deterministic simulators, not live LLM agents.",
      capabilitiesSnapshot: {
        nativeSubagents: "UNKNOWN",
        independentContexts: "UNKNOWN",
        concurrentExecution: "UNKNOWN",
      },
    };
  }

  const caps = hostCapabilities || detectHostCapabilities(env, []);
  const nativeSubagents = caps?.nativeSubagents?.status || "UNKNOWN";
  const independentContexts = caps?.independentContexts?.status || "UNKNOWN";
  const concurrentExecution = caps?.concurrentExecution?.status || "UNKNOWN";

  const canConcurrent =
    nativeSubagents === "AVAILABLE" &&
    independentContexts === "AVAILABLE" &&
    concurrentExecution === "AVAILABLE";
  const canNativeSequential = nativeSubagents === "AVAILABLE";

  const snapshot = { nativeSubagents, independentContexts, concurrentExecution };

  if (requestedMode === EXECUTION_MODES.NATIVE_CONCURRENT) {
    if (canConcurrent) {
      return {
        mode: EXECUTION_MODES.NATIVE_CONCURRENT,
        concurrentAgentsExecuted: true,
        simulated: false,
        downgradedFromRequested: false,
        warning: null,
        capabilitiesSnapshot: snapshot,
      };
    }
    const fallbackMode = canNativeSequential
      ? EXECUTION_MODES.NATIVE_SEQUENTIAL
      : EXECUTION_MODES.SEQUENTIAL_FALLBACK;
    return {
      mode: fallbackMode,
      concurrentAgentsExecuted: false,
      simulated: false,
      downgradedFromRequested: true,
      warning: `Requested "native-concurrent" is unavailable (nativeSubagents=${nativeSubagents}, independentContexts=${independentContexts}, concurrentExecution=${concurrentExecution}); operating honestly in "${fallbackMode}".`,
      capabilitiesSnapshot: snapshot,
    };
  }

  if (requestedMode === EXECUTION_MODES.NATIVE_SEQUENTIAL) {
    if (canNativeSequential) {
      return {
        mode: EXECUTION_MODES.NATIVE_SEQUENTIAL,
        concurrentAgentsExecuted: false,
        simulated: false,
        downgradedFromRequested: false,
        warning: null,
        capabilitiesSnapshot: snapshot,
      };
    }
    return {
      mode: EXECUTION_MODES.SEQUENTIAL_FALLBACK,
      concurrentAgentsExecuted: false,
      simulated: false,
      downgradedFromRequested: true,
      warning: `Requested "native-sequential" is unavailable (nativeSubagents=${nativeSubagents}); operating honestly in "sequential-fallback".`,
      capabilitiesSnapshot: snapshot,
    };
  }

  if (requestedMode === EXECUTION_MODES.SEQUENTIAL_FALLBACK) {
    return {
      mode: EXECUTION_MODES.SEQUENTIAL_FALLBACK,
      concurrentAgentsExecuted: false,
      simulated: false,
      downgradedFromRequested: false,
      warning: null,
      capabilitiesSnapshot: snapshot,
    };
  }

  // Auto-detect honestly without overclaiming
  if (canConcurrent) {
    return {
      mode: EXECUTION_MODES.NATIVE_CONCURRENT,
      concurrentAgentsExecuted: true,
      simulated: false,
      downgradedFromRequested: false,
      warning: null,
      capabilitiesSnapshot: snapshot,
    };
  }
  if (canNativeSequential) {
    return {
      mode: EXECUTION_MODES.NATIVE_SEQUENTIAL,
      concurrentAgentsExecuted: false,
      simulated: false,
      downgradedFromRequested: false,
      warning: null,
      capabilitiesSnapshot: snapshot,
    };
  }
  return {
    mode: EXECUTION_MODES.SEQUENTIAL_FALLBACK,
    concurrentAgentsExecuted: false,
    simulated: false,
    downgradedFromRequested: false,
    warning: "Host concurrent subagent capabilities are unverified/unavailable; running in sequential-fallback mode.",
    capabilitiesSnapshot: snapshot,
  };
}

/**
 * Evaluate multi-cycle plateau conditions without relying on a single hardcoded percentage.
 * Small improvements that resolve BLOCKER/CRITICAL issues exempt the window from plateauing.
 *
 * @param {Array<Record<string, any>>} cycleHistory
 * @param {Array<Record<string, any>>} [issues]
 * @param {Partial<typeof DEFAULT_PLATEAU_CONFIG> | null} [plateauConfig]
 */
export function detectPlateau(cycleHistory = [], issues = [], plateauConfig = null) {
  const cfg = resolvePlateauConfig(plateauConfig);
  const history = Array.isArray(cycleHistory) ? cycleHistory : [];
  if (history.length < cfg.windowSize) {
    return {
      detected: false,
      reason: `Insufficient cycles (${history.length} < windowSize ${cfg.windowSize}) to declare a plateau.`,
      config: cfg,
      windowCycles: history.length,
      criticalFixesInWindow: 0,
      repeatedIssuesDetected: false,
      offsetRegressionsDetected: false,
      noNewFindingsInWindow: false,
    };
  }

  const windowSlice = history.slice(-cfg.windowSize);
  const criticalFixesInWindow = windowSlice.reduce(
    (sum, c) => sum + Number(c.criticalIssuesResolved || 0),
    0,
  );
  const totalMeaningfulImprovements = windowSlice.reduce(
    (sum, c) => sum + Number(c.meaningfulImprovementsCount || 0),
    0,
  );
  const totalRegressions = windowSlice.reduce(
    (sum, c) => sum + Number(c.regressionsCount || 0),
    0,
  );
  const hasNewFindings = windowSlice.some((c) => Number(c.newFindingsCount || 0) > 0);
  const repeatedInHistory = windowSlice.filter(
    (c) => Array.isArray(c.reopenedIssueIds) && c.reopenedIssueIds.length > 0,
  ).length;
  const repeatedInQueue = (Array.isArray(issues) ? issues : []).some(
    (item) =>
      Number(item.reopenCount || 0) >= cfg.maxRepeatedIssueCycles ||
      Number(item.recurrenceCount || 1) >= cfg.maxRepeatedIssueCycles + 1,
  );

  // Critical fix exemption: resolving a BLOCKER or CRITICAL issue is meaningful even if small
  if (criticalFixesInWindow > 0 && totalRegressions === 0) {
    return {
      detected: false,
      reason: `Window resolved ${criticalFixesInWindow} critical issue(s) with no regressions; exempt from plateau.`,
      config: cfg,
      windowCycles: windowSlice.length,
      criticalFixesInWindow,
      repeatedIssuesDetected: false,
      offsetRegressionsDetected: false,
      noNewFindingsInWindow: !hasNewFindings,
    };
  }

  const noMeaningfulImprovement = totalMeaningfulImprovements < cfg.minMeaningfulImprovements;
  const offsetRegressionsDetected =
    cfg.haltOnOffsetRegressions &&
    totalRegressions > 0 &&
    totalMeaningfulImprovements > 0 &&
    totalRegressions >= totalMeaningfulImprovements;
  const repeatedIssuesDetected =
    repeatedInHistory >= cfg.maxRepeatedIssueCycles || repeatedInQueue;
  const noNewFindingsInWindow = !hasNewFindings;

  const reasons = [];
  if (noMeaningfulImprovement) {
    reasons.push(
      `Only ${totalMeaningfulImprovements} meaningful improvement(s) across last ${windowSlice.length} cycles (minimum ${cfg.minMeaningfulImprovements}).`,
    );
  }
  if (offsetRegressionsDetected) {
    reasons.push(
      `Improvements (${totalMeaningfulImprovements}) were offset by regressions (${totalRegressions}) across last ${windowSlice.length} cycles.`,
    );
  }
  if (repeatedIssuesDetected) {
    reasons.push(
      `Recurring/reopened issue threshold reached (maxRepeatedIssueCycles=${cfg.maxRepeatedIssueCycles}).`,
    );
  }
  if (noMeaningfulImprovement && noNewFindingsInWindow) {
    reasons.push("Critic produced no genuinely new actionable findings across the plateau window.");
  }

  const detected =
    noMeaningfulImprovement || offsetRegressionsDetected || repeatedIssuesDetected;

  return {
    detected,
    reason: detected
      ? reasons.join(" ")
      : `Progress continues (${totalMeaningfulImprovements} meaningful improvement(s) across last ${windowSlice.length} cycles).`,
    config: cfg,
    windowCycles: windowSlice.length,
    criticalFixesInWindow,
    totalMeaningfulImprovements,
    totalRegressions,
    repeatedIssuesDetected,
    offsetRegressionsDetected,
    noNewFindingsInWindow,
  };
}

/**
 * Evaluate a single adaptive execution cycle using structured critic assessments,
 * issue queue status, verification evidence, regression checks, human control triggers,
 * and measurable budgets.
 *
 * @param {{
 *   session: Record<string, any>,
 *   cycleInput: Record<string, any>,
 *   plateauConfig?: Partial<typeof DEFAULT_PLATEAU_CONFIG> | null,
 *   at?: string,
 * }} options
 */
export function evaluateAdaptiveCycle({
  session,
  cycleInput,
  plateauConfig = null,
  at = new Date().toISOString(),
} = {}) {
  if (!session || typeof session !== "object" || Array.isArray(session)) {
    throw badArgs("evaluateAdaptiveCycle requires a session object");
  }
  if (!isPlainObject(cycleInput)) {
    throw badArgs("evaluateAdaptiveCycle requires a cycleInput object");
  }

  const effectivePlateauConfig = resolvePlateauConfig(plateauConfig || session.plateauConfig || null);
  const issues = Array.isArray(session.issues) ? session.issues : [];
  const queueSummary = summarizeIssueQueue(issues);
  const budgetStatus = checkBudgetStatus(session.budget || {});

  // Validate dimension assessments
  const rawDimensions = isPlainObject(cycleInput.dimensions) ? cycleInput.dimensions : {};
  const dimensions = {};
  let meaningfulImprovementsCount = 0;
  let regressedDimensions = [];
  let ambiguousDimensions = [];

  for (const dim of EVALUATION_DIMENSIONS) {
    const val = rawDimensions[dim] ?? DIMENSION_VERDICTS.NOT_EVALUATED;
    if (!DIMENSION_VERDICT_SET.has(val)) {
      throw badArgs(
        `Invalid verdict "${String(val)}" for evaluation dimension "${dim}". Expected one of: ${Object.values(DIMENSION_VERDICTS).join(", ")}.`,
        { dimension: dim, value: val },
      );
    }
    dimensions[dim] = val;
    if (val === DIMENSION_VERDICTS.IMPROVED) meaningfulImprovementsCount += 1;
    if (val === DIMENSION_VERDICTS.REGRESSED) regressedDimensions.push(dim);
    if (val === DIMENSION_VERDICTS.AMBIGUOUS) ambiguousDimensions.push(dim);
  }

  const resolvedThisCycle = Array.isArray(cycleInput.resolvedIssueIds)
    ? cycleInput.resolvedIssueIds.filter((id) => typeof id === "string" && id.trim())
    : [];
  const criticalIssuesResolved = Number.isInteger(cycleInput.criticalIssuesResolved)
    ? cycleInput.criticalIssuesResolved
    : resolvedThisCycle.filter((id) => {
        const found = issues.find((i) => i.id === id);
        return found && (found.severity === "BLOCKER" || found.severity === "CRITICAL");
      }).length;

  const newFindingsCount = Number.isInteger(cycleInput.newFindingsCount) && cycleInput.newFindingsCount >= 0
    ? cycleInput.newFindingsCount
    : 0;
  const reopenedIssueIds = Array.isArray(cycleInput.reopenedIssueIds)
    ? cycleInput.reopenedIssueIds.filter((id) => typeof id === "string" && id.trim())
    : [];

  // Normalize regression signals
  const rawReg = isPlainObject(cycleInput.regressions) ? cycleInput.regressions : {};
  const accessibilityRegression =
    Boolean(rawReg.accessibility) || dimensions.accessibility === DIMENSION_VERDICTS.REGRESSED;
  const performanceRegression =
    Boolean(rawReg.performance) || dimensions.performance === DIMENSION_VERDICTS.REGRESSED;
  const responsiveRegression =
    Boolean(rawReg.responsive) || dimensions.responsiveBehavior === DIMENSION_VERDICTS.REGRESSED;
  const functionalRegression =
    Boolean(rawReg.functional) || dimensions.functionalCorrectness === DIMENSION_VERDICTS.REGRESSED;
  const runtimeErrors = Array.isArray(rawReg.runtimeErrors)
    ? rawReg.runtimeErrors.filter((e) => typeof e === "string" && e.trim())
    : Boolean(rawReg.runtimeError)
      ? [String(rawReg.runtimeError)]
      : [];
  const severeRegression = Boolean(rawReg.severe) || runtimeErrors.length > 0 || accessibilityRegression || functionalRegression;
  const regressionsCount =
    (accessibilityRegression ? 1 : 0) +
    (performanceRegression ? 1 : 0) +
    (responsiveRegression ? 1 : 0) +
    (functionalRegression ? 1 : 0) +
    (runtimeErrors.length > 0 ? 1 : 0) +
    regressedDimensions.filter(
      (d) =>
        d !== "accessibility" &&
        d !== "performance" &&
        d !== "responsiveBehavior" &&
        d !== "functionalCorrectness",
    ).length;

  const regressionSummary = {
    detected: regressionsCount > 0,
    severe: severeRegression,
    count: regressionsCount,
    regressedDimensions,
    accessibility: accessibilityRegression,
    performance: performanceRegression,
    responsive: responsiveRegression,
    functional: functionalRegression,
    runtimeErrors,
  };

  // Validate human intervention triggers
  const rawTriggers = Array.isArray(cycleInput.humanTriggers) ? cycleInput.humanTriggers : [];
  const humanTriggers = [];
  for (const t of rawTriggers) {
    if (!HUMAN_TRIGGER_SET.has(t)) {
      throw badArgs(
        `Unknown human intervention trigger "${String(t)}". Expected one of: ${Object.values(HUMAN_INTERVENTION_TRIGGERS).join(", ")}.`,
        { trigger: t },
      );
    }
    if (!humanTriggers.includes(t)) humanTriggers.push(t);
  }

  const criticAssessment = isPlainObject(cycleInput.criticAssessment)
    ? cycleInput.criticAssessment
    : {};
  const criticActor = criticAssessment.actor || "critic";
  const criticVerified = Boolean(criticAssessment.independentVerificationPerformed) && criticActor === "critic";
  const qualityTargetMet = Boolean(criticAssessment.qualityTargetMet);
  const criticAmbiguous =
    Boolean(criticAssessment.ambiguous) ||
    ambiguousDimensions.length > 0 ||
    criticAssessment.reliability === "UNRELIABLE";

  const previousFindingsResolved =
    queueSummary.readyForReviewCount === 0 &&
    queueSummary.unresolvedCriticalCount === 0 &&
    (cycleInput.previousFindingsResolved !== undefined
      ? Boolean(cycleInput.previousFindingsResolved)
      : queueSummary.unresolvedHighPriorityCount === 0);

  const cycleNumber = (Array.isArray(session.cycleHistory) ? session.cycleHistory.length : 0) + 1;
  const cycleRecord = {
    cycleNumber,
    at,
    dimensions,
    meaningfulImprovementsCount,
    criticalIssuesResolved,
    resolvedIssueIds: resolvedThisCycle,
    newFindingsCount,
    reopenedIssueIds,
    regressionsCount,
    regressionSummary,
    ambiguousDimensions,
    unresolvedCount: queueSummary.unresolvedCount,
    unresolvedHighPriorityCount: queueSummary.unresolvedHighPriorityCount,
    unresolvedCriticalCount: queueSummary.unresolvedCriticalCount,
    readyForReviewCount: queueSummary.readyForReviewCount,
    criticVerified,
    qualityTargetMet,
    criticAmbiguous,
    note: typeof cycleInput.note === "string" ? cycleInput.note.trim() : null,
    evidenceRefs: Array.isArray(cycleInput.evidenceRefs)
      ? cycleInput.evidenceRefs.filter((e) => typeof e === "string" && e.trim())
      : [],
  };

  const nextHistory = [...(Array.isArray(session.cycleHistory) ? session.cycleHistory : []), cycleRecord];
  const plateau = detectPlateau(nextHistory, issues, effectivePlateauConfig);

  const blockedReasons = [];
  if (cycleInput.blocked === true) {
    blockedReasons.push(
      typeof cycleInput.blockedReason === "string" && cycleInput.blockedReason.trim()
        ? cycleInput.blockedReason.trim()
        : "Execution blocked by external or environmental prerequisite.",
    );
  }
  const hasBlockedMajorIssue = issues.some(
    (i) =>
      i.lifecycleState === ISSUE_LIFECYCLE_STATES.BLOCKED &&
      (i.severity === "BLOCKER" || i.severity === "CRITICAL"),
  );
  if (hasBlockedMajorIssue) {
    blockedReasons.push("One or more BLOCKER/CRITICAL issues are in BLOCKED state.");
  }

  let decision = DECISION_OUTCOMES.CONTINUE;
  let recommendedNextState = EXECUTION_STATES.REFINEMENT;
  let recommendedAction = "Apply scoped builder refinements for remaining actionable issues and re-verify with the critic.";
  const reasons = [];
  let humanIntervention = null;

  // Priority 1: Explicit human intervention triggers
  if (humanTriggers.length > 0) {
    decision = DECISION_OUTCOMES.NEEDS_HUMAN_DECISION;
    recommendedNextState = EXECUTION_STATES.BLOCKED;
    recommendedAction = `Pause and request human decision for: ${humanTriggers.join(", ")}.`;
    reasons.push(`Human intervention required: ${humanTriggers.join(", ")}.`);
    humanIntervention = {
      required: true,
      triggers: humanTriggers,
      summary: typeof cycleInput.humanDecisionSummary === "string"
        ? cycleInput.humanDecisionSummary.trim()
        : recommendedAction,
      at,
    };
  }
  // Priority 2: Severe regression detected -> stop/rollback refinement path
  else if (severeRegression) {
    decision = DECISION_OUTCOMES.REGRESSION_DETECTED;
    recommendedNextState = EXECUTION_STATES.REGRESSION_HALTED;
    recommendedAction = "Halt current refinement path and restore checkpoint or propose a safe targeted fix.";
    reasons.push(
      `Significant regression detected (${[
        accessibilityRegression ? "accessibility" : null,
        functionalRegression ? "functional" : null,
        performanceRegression ? "performance" : null,
        responsiveRegression ? "responsive" : null,
        runtimeErrors.length > 0 ? `runtimeErrors(${runtimeErrors.length})` : null,
      ].filter(Boolean).join(", ")}).`,
    );
  }
  // Priority 3: Blocked state
  else if (blockedReasons.length > 0) {
    decision = DECISION_OUTCOMES.BLOCKED;
    recommendedNextState = EXECUTION_STATES.BLOCKED;
    recommendedAction = "Resolve blocking prerequisite or escalate to human operator before continuing.";
    reasons.push(...blockedReasons);
  }
  // Priority 4: Hard budget exhausted
  else if (budgetStatus.exhausted) {
    decision = DECISION_OUTCOMES.BUDGET_EXHAUSTED;
    recommendedNextState = EXECUTION_STATES.BUDGET_EXHAUSTED;
    recommendedAction = "Preserve current state, summarize unfinished issues, and request a budget increase if further refinement is desired.";
    reasons.push(`Hard resource budget exhausted for: ${budgetStatus.breachedDimensions.join(", ")}.`);
    humanIntervention = {
      required: true,
      triggers: [HUMAN_INTERVENTION_TRIGGERS.BUDGET_INCREASE_REQUIRED],
      summary: `Budget exhausted on ${budgetStatus.breachedDimensions.join(", ")}.`,
      at,
    };
  }
  // Priority 5: Genuine convergence (independent critic verification required; zero unresolved critical/high/pending review)
  else if (
    criticVerified &&
    qualityTargetMet &&
    !criticAmbiguous &&
    !regressionSummary.detected &&
    queueSummary.unresolvedCriticalCount === 0 &&
    queueSummary.unresolvedHighPriorityCount === 0 &&
    queueSummary.readyForReviewCount === 0 &&
    previousFindingsResolved
  ) {
    decision = DECISION_OUTCOMES.CONVERGED;
    recommendedNextState = EXECUTION_STATES.CONVERGED;
    recommendedAction = "Finalize session and seal verification receipt.";
    reasons.push("Quality target met with independent critic verification, zero regressions, and no unresolved high-priority or unverified issues.");
  }
  // Priority 6: Ambiguous assessment -> investigate before stopping or escalate if major issue uncertain
  else if (criticAmbiguous) {
    if (queueSummary.unresolvedCriticalCount > 0 && plateau.detected) {
      decision = DECISION_OUTCOMES.NEEDS_HUMAN_DECISION;
      recommendedNextState = EXECUTION_STATES.BLOCKED;
      recommendedAction = "Escalate ambiguous major issue resolution to a human reviewer.";
      reasons.push("Critic assessment is ambiguous on unresolved critical issue(s) across repeated cycles.");
      humanIntervention = {
        required: true,
        triggers: [HUMAN_INTERVENTION_TRIGGERS.MAJOR_RESOLUTION_UNCERTAIN],
        summary: "Cannot reliably determine whether unresolved critical issue(s) are resolved.",
        at,
      };
    } else {
      decision = DECISION_OUTCOMES.CONTINUE;
      recommendedNextState = EXECUTION_STATES.BROWSER_INSPECTION;
      recommendedAction = "Run focused browser inspection / additional evidence capture to resolve ambiguous assessment before further edits.";
      reasons.push(
        `Results are ambiguous (${ambiguousDimensions.join(", ") || "critic reliability uncertain"}); investigate with fresh browser evidence instead of guessing.`,
      );
    }
  }
  // Priority 7: Minor regression offset against improvements -> investigate/revert
  else if (regressionSummary.detected && meaningfulImprovementsCount <= regressionsCount) {
    decision = DECISION_OUTCOMES.REGRESSION_DETECTED;
    recommendedNextState = EXECUTION_STATES.REGRESSION_HALTED;
    recommendedAction = "Stop current refinement path because regressions offset or exceed improvements.";
    reasons.push(
      `Regressions (${regressionsCount}) offset or exceeded improvements (${meaningfulImprovementsCount}).`,
    );
  }
  // Priority 8: Plateau / diminishing returns
  else if (plateau.detected) {
    decision = DECISION_OUTCOMES.DIMINISHING_RETURNS;
    recommendedNextState =
      queueSummary.unresolvedCriticalCount > 0 || queueSummary.unresolvedHighPriorityCount > 0
        ? EXECUTION_STATES.QUALITY_BELOW_TARGET
        : EXECUTION_STATES.PARTIALLY_COMPLETE;
    recommendedAction = "Stop speculative edits due to diminishing returns and report remaining issues honestly.";
    reasons.push(plateau.reason);
  }
  // Priority 9: Continue refining
  else {
    decision = DECISION_OUTCOMES.CONTINUE;
    recommendedNextState =
      queueSummary.readyForReviewCount > 0
        ? EXECUTION_STATES.VERIFICATION
        : EXECUTION_STATES.REFINEMENT;
    if (criticalIssuesResolved > 0) {
      reasons.push(`Critical issue fix resolved ${criticalIssuesResolved} BLOCKER/CRITICAL finding(s); continuing adaptive workflow.`);
    } else if (meaningfulImprovementsCount > 0) {
      reasons.push(`Meaningful improvement recorded in ${meaningfulImprovementsCount} dimension(s); continuing within budget.`);
    } else if (queueSummary.readyForReviewCount > 0) {
      reasons.push(`${queueSummary.readyForReviewCount} issue(s) await independent critic verification.`);
    } else {
      reasons.push("Actionable issues remain and resource budget permits another cycle.");
    }
  }

  return {
    decision,
    recommendedNextState,
    recommendedAction,
    reasons,
    humanIntervention,
    plateau,
    regressionSummary,
    budgetStatus,
    queueSummary,
    cycleRecord: {
      ...cycleRecord,
      decision,
    },
  };
}
