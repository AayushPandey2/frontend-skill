import test from "node:test";
import assert from "node:assert/strict";
import { allocateBudget, recordResourceUsage } from "../../skills/formforge/scripts/lib/handoff/budget.mjs";
import {
  DECISION_OUTCOMES,
  EXECUTION_MODES,
  HUMAN_INTERVENTION_TRIGGERS,
  detectExecutionMode,
  detectPlateau,
  evaluateAdaptiveCycle,
} from "../../skills/formforge/scripts/lib/handoff/controller.mjs";

function baseSession(overrides = {}) {
  return {
    taskId: "task-conv",
    state: "VERIFICATION",
    issues: [],
    cycleHistory: [],
    budget: allocateBudget({ budgetProfile: "standard-site", scope: "greenfield" }),
    plateauConfig: {
      windowSize: 2,
      minMeaningfulImprovements: 1,
      maxRepeatedIssueCycles: 2,
      haltOnOffsetRegressions: true,
    },
    ...overrides,
  };
}

test("scenario 1: continuous meaningful improvement -> CONTINUE", () => {
  const res = evaluateAdaptiveCycle({
    session: baseSession({
      issues: [{ id: "I-1", severity: "MAJOR", lifecycleState: "OPEN" }],
    }),
    cycleInput: {
      dimensions: {
        visualHierarchy: "IMPROVED",
        typography: "IMPROVED",
        layoutComposition: "UNCHANGED",
      },
      newFindingsCount: 1,
      criticAssessment: { independentVerificationPerformed: true, qualityTargetMet: false },
    },
  });
  assert.equal(res.decision, DECISION_OUTCOMES.CONTINUE);
  assert.equal(res.plateau.detected, false);
});

test("scenario 2: no improvement across consecutive cycles -> DIMINISHING_RETURNS", () => {
  const prior = evaluateAdaptiveCycle({
    session: baseSession({
      issues: [{ id: "I-1", severity: "MINOR", lifecycleState: "OPEN" }],
    }),
    cycleInput: {
      dimensions: { visualHierarchy: "UNCHANGED", typography: "UNCHANGED" },
      newFindingsCount: 0,
      criticAssessment: { independentVerificationPerformed: true, qualityTargetMet: false },
    },
  });
  const second = evaluateAdaptiveCycle({
    session: baseSession({
      issues: [{ id: "I-1", severity: "MINOR", lifecycleState: "OPEN" }],
      cycleHistory: [prior.cycleRecord],
    }),
    cycleInput: {
      dimensions: { visualHierarchy: "UNCHANGED", typography: "UNCHANGED" },
      newFindingsCount: 0,
      criticAssessment: { independentVerificationPerformed: true, qualityTargetMet: false },
    },
  });
  assert.equal(second.decision, DECISION_OUTCOMES.DIMINISHING_RETURNS);
  assert.equal(second.plateau.detected, true);
  assert.equal(second.recommendedNextState, "PARTIALLY_COMPLETE");
});

test("scenario 3: small but important critical fix prevents plateau -> CONTINUE", () => {
  const prior = {
    cycleNumber: 1,
    meaningfulImprovementsCount: 0,
    criticalIssuesResolved: 0,
    regressionsCount: 0,
    newFindingsCount: 0,
    reopenedIssueIds: [],
  };
  const res = evaluateAdaptiveCycle({
    session: baseSession({
      cycleHistory: [prior],
      issues: [{ id: "CRIT-1", severity: "CRITICAL", lifecycleState: "VERIFIED_RESOLVED" }],
    }),
    cycleInput: {
      dimensions: { functionalCorrectness: "UNCHANGED" },
      resolvedIssueIds: ["CRIT-1"],
      criticalIssuesResolved: 1,
      criticAssessment: { independentVerificationPerformed: true, qualityTargetMet: false },
    },
  });
  assert.equal(res.decision, DECISION_OUTCOMES.CONTINUE);
  assert.equal(res.plateau.detected, false);
});

test("scenario 4: repeated/reopened issues trigger plateau -> DIMINISHING_RETURNS", () => {
  const plateau = detectPlateau(
    [
      { meaningfulImprovementsCount: 1, criticalIssuesResolved: 0, regressionsCount: 0, reopenedIssueIds: ["ISS-9"] },
      { meaningfulImprovementsCount: 1, criticalIssuesResolved: 0, regressionsCount: 0, reopenedIssueIds: ["ISS-9"] },
    ],
    [{ id: "ISS-9", reopenCount: 2, recurrenceCount: 3 }],
    { windowSize: 2, maxRepeatedIssueCycles: 2 },
  );
  assert.equal(plateau.detected, true);
  assert.equal(plateau.repeatedIssuesDetected, true);
});

test("scenario 5: improvements offset by regressions -> REGRESSION_DETECTED", () => {
  const res = evaluateAdaptiveCycle({
    session: baseSession(),
    cycleInput: {
      dimensions: { visualHierarchy: "IMPROVED", responsiveBehavior: "REGRESSED" },
      regressions: { responsive: true },
      criticAssessment: { independentVerificationPerformed: true, qualityTargetMet: false },
    },
  });
  assert.equal(res.decision, DECISION_OUTCOMES.REGRESSION_DETECTED);
  assert.equal(res.recommendedNextState, "REGRESSION_HALTED");
});

test("scenario 6: ambiguous critic assessment investigates instead of prematurely stopping", () => {
  const res = evaluateAdaptiveCycle({
    session: baseSession({
      issues: [{ id: "M-1", severity: "MINOR", lifecycleState: "OPEN" }],
    }),
    cycleInput: {
      dimensions: { assetSelection: "AMBIGUOUS" },
      criticAssessment: { independentVerificationPerformed: true, ambiguous: true, qualityTargetMet: false },
    },
  });
  assert.equal(res.decision, DECISION_OUTCOMES.CONTINUE);
  assert.equal(res.recommendedNextState, "BROWSER_INSPECTION");
});

test("scenario 7: hard budget exhaustion stops cleanly and requests human decision", () => {
  const tinyBudget = allocateBudget({
    budgetProfile: "standard-site",
    overrides: { limits: { refinementCycles: 1 } },
  });
  const exhausted = recordResourceUsage(tinyBudget, { refinementCycles: 1 }).budget;
  const res = evaluateAdaptiveCycle({
    session: baseSession({ budget: exhausted }),
    cycleInput: {
      dimensions: { typography: "IMPROVED" },
      criticAssessment: { independentVerificationPerformed: true, qualityTargetMet: false },
    },
  });
  assert.equal(res.decision, DECISION_OUTCOMES.BUDGET_EXHAUSTED);
  assert.equal(res.recommendedNextState, "BUDGET_EXHAUSTED");
  assert.deepEqual(res.humanIntervention.triggers, [HUMAN_INTERVENTION_TRIGGERS.BUDGET_INCREASE_REQUIRED]);
});

test("scenario 8: genuine convergence requires independent critic verification and zero unresolved high-priority", () => {
  const selfClaim = evaluateAdaptiveCycle({
    session: baseSession(),
    cycleInput: {
      dimensions: { visualHierarchy: "IMPROVED" },
      criticAssessment: { actor: "builder", independentVerificationPerformed: true, qualityTargetMet: true },
    },
  });
  assert.notEqual(selfClaim.decision, DECISION_OUTCOMES.CONVERGED);

  const converged = evaluateAdaptiveCycle({
    session: baseSession({
      issues: [{ id: "I-1", severity: "MAJOR", lifecycleState: "VERIFIED_RESOLVED" }],
    }),
    cycleInput: {
      dimensions: { visualHierarchy: "IMPROVED", accessibility: "UNCHANGED" },
      criticAssessment: { actor: "critic", independentVerificationPerformed: true, qualityTargetMet: true },
    },
  });
  assert.equal(converged.decision, DECISION_OUTCOMES.CONVERGED);
  assert.equal(converged.recommendedNextState, "CONVERGED");
});

test("human intervention triggers pause execution explicitly", () => {
  const res = evaluateAdaptiveCycle({
    session: baseSession(),
    cycleInput: {
      humanTriggers: [HUMAN_INTERVENTION_TRIGGERS.DESIGN_DIRECTION_AMBIGUOUS],
      criticAssessment: { independentVerificationPerformed: true, qualityTargetMet: false },
    },
  });
  assert.equal(res.decision, DECISION_OUTCOMES.NEEDS_HUMAN_DECISION);
  assert.equal(res.recommendedNextState, "BLOCKED");
  assert.equal(res.humanIntervention.required, true);
});

test("detectExecutionMode never falsely claims native-concurrent without verified host capabilities", () => {
  const unverified = detectExecutionMode({ env: {}, requestedMode: EXECUTION_MODES.NATIVE_CONCURRENT });
  assert.equal(unverified.concurrentAgentsExecuted, false);
  assert.equal(unverified.downgradedFromRequested, true);
  assert.equal(unverified.mode, EXECUTION_MODES.SEQUENTIAL_FALLBACK);

  const verified = detectExecutionMode({
    env: {},
    requestedMode: EXECUTION_MODES.NATIVE_CONCURRENT,
    hostCapabilities: {
      nativeSubagents: { status: "AVAILABLE" },
      independentContexts: { status: "AVAILABLE" },
      concurrentExecution: { status: "AVAILABLE" },
    },
  });
  assert.equal(verified.mode, EXECUTION_MODES.NATIVE_CONCURRENT);
  assert.equal(verified.concurrentAgentsExecuted, true);
});
