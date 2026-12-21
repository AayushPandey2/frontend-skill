import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  allocateBudget,
  checkBudgetStatus,
  reallocateStageBudget,
  recordResourceUsage,
  selectWorkflowMode,
  summarizeResourceReport,
} from "../../skills/formforge/scripts/lib/handoff/budget.mjs";
import {
  initExecutionSession,
  resumeExecutionSession,
  saveExecutionSession,
} from "../../skills/formforge/scripts/lib/handoff/session.mjs";

test("routes small tasks to direct-focused and larger scopes to two-agent-adaptive", () => {
  const small = selectWorkflowMode({ budgetProfile: "small-edit", scope: "bugfix" });
  assert.equal(small.workflowMode, "direct-focused");
  assert.equal(small.twoAgentRecommended, false);

  const forced = selectWorkflowMode({ budgetProfile: "small-edit", forceTwoAgent: true });
  assert.equal(forced.workflowMode, "two-agent-adaptive");

  const full = selectWorkflowMode({ budgetProfile: "standard-site", scope: "greenfield" });
  assert.equal(full.workflowMode, "two-agent-adaptive");
  assert.equal(full.twoAgentRecommended, true);
});

test("reports unmeasured provider token dimensions as UNAVAILABLE, never 0", () => {
  const budget = allocateBudget({ budgetProfile: "standard-site" });
  const report = summarizeResourceReport(budget, { stopReason: null });
  assert.equal(report.measuredConsumption.modelInputTokens, "UNAVAILABLE");
  assert.equal(report.measuredConsumption.modelOutputTokens, "UNAVAILABLE");
  assert.equal(report.measuredConsumption.modelCalls, "UNAVAILABLE");
  assert.equal(report.remainingBudget.modelInputTokens, "UNAVAILABLE");
  assert.equal(report.measuredConsumption.browserInspections, 0);
  assert.equal(report.remainingBudget.browserInspections, budget.hardLimits.browserInspections);
  assert.ok(report.unavailableDimensions.includes("modelInputTokens"));
});

test("consumes resources, reallocates unused stage reserves, and enforces hard limits", () => {
  let budget = allocateBudget({
    budgetProfile: "standard-site",
    overrides: { limits: { browserInspections: 10, refinementCycles: 4 } },
  });

  // Initial stage allocation sums cleanly to hardLimit
  const sumBefore = Object.values(budget.stageAllocations.browserInspections).reduce((a, b) => a + b, 0);
  assert.equal(sumBefore, 10);

  // Reallocate 2 unused inspections from initialImplementation to finalVerification
  budget = reallocateStageBudget(budget, {
    fromStage: "initialImplementation",
    toStage: "finalVerification",
    dimension: "browserInspections",
    amount: 2,
    reason: "Shift unused reserve for final verification",
  });
  const sumAfter = Object.values(budget.stageAllocations.browserInspections).reduce((a, b) => a + b, 0);
  assert.equal(sumAfter, 10);

  // Exceeding unused reserve fails clearly
  assert.throws(
    () =>
      reallocateStageBudget(budget, {
        fromStage: "initialImplementation",
        toStage: "finalVerification",
        dimension: "browserInspections",
        amount: 99,
      }),
    (err) => err.code === "BUDGET_REALLOCATION_EXCEEDS_RESERVE",
  );

  // Normal usage + counters
  const rec1 = recordResourceUsage(
    budget,
    { browserInspections: 3, screenshots: 6, toolCalls: 5 },
    { stage: "independentInspection", counters: { criticInspections: 1, browserExperiments: 2 } },
  );
  budget = rec1.budget;
  assert.equal(rec1.status.exhausted, false);

  // Hard limit enforcement blocks exceeding configured cap
  assert.throws(
    () => recordResourceUsage(budget, { refinementCycles: 5 }, { enforceHardLimit: true }),
    (err) => err.code === "BUDGET_EXHAUSTED",
  );

  // Reaching exact limit marks budget exhausted
  const rec2 = recordResourceUsage(budget, { refinementCycles: 4 });
  assert.equal(checkBudgetStatus(rec2.budget).exhausted, true);
  assert.deepEqual(checkBudgetStatus(rec2.budget).breachedDimensions, ["refinementCycles"]);

  const summary = summarizeResourceReport(rec2.budget, { stopReason: "Budget cap reached" });
  assert.equal(summary.criticInspections, 1);
  assert.equal(summary.browserExperiments, 2);
  assert.equal(summary.stopReason, "Budget cap reached");
});

test("preserves partially consumed budgets across interrupted execution and recovery", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-alpha7-budget-"));
  try {
    const init = initExecutionSession({
      projectDir: tmpDir,
      intent: "Build a SaaS landing page",
      taskId: "task-budget-rec",
    });
    const rec = recordResourceUsage(
      init.session.budget,
      { browserInspections: 4, screenshots: 8, wallClockMs: 12000 },
      { stage: "independentInspection", counters: { criticInspections: 2, acceptedPatches: 1 } },
    );
    saveExecutionSession(tmpDir, { ...init.session, budget: rec.budget });

    const resumed = resumeExecutionSession(tmpDir);
    assert.equal(resumed.ok, true);
    assert.equal(resumed.session.budget.measured.browserInspections, 4);
    assert.equal(resumed.session.budget.measured.screenshots, 8);
    assert.equal(resumed.session.budget.measured.modelInputTokens, null);
    assert.equal(resumed.session.budget.counters.criticInspections, 2);
    assert.equal(resumed.session.budget.counters.acceptedPatches, 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
