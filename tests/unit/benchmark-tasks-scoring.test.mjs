import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  BENCHMARK_CATEGORIES,
  REPO_ROOT,
  getBenchmarkTask,
  listBenchmarkTasks,
  loadTaskRegistry,
  validateTaskDefinition,
} from "../../benchmarks/lib/tasks.mjs";
import { resolveViewports } from "../../benchmarks/lib/viewports.mjs";
import { evaluateBriefAdherence, evaluateVisualEvidence } from "../../benchmarks/lib/evaluators.mjs";
import { CRITICAL_FAILURE_CAP, scoreTaskEvaluation } from "../../benchmarks/lib/scoring.mjs";

test("registry contains >= 22 valid schema-compliant tasks across all 6 categories and 6 controlled fixtures", () => {
  const reg = loadTaskRegistry();
  assert.equal(reg.tasks.length, 22);
  for (const cat of BENCHMARK_CATEGORIES) {
    const inCat = listBenchmarkTasks({ category: cat });
    assert.ok(inCat.length >= 3, `Expected >= 3 tasks in category ${cat}, got ${inCat.length}`);
  }
  const fixtures = listBenchmarkTasks({ fixtureOnly: true });
  assert.equal(fixtures.length, 6);
  for (const task of fixtures) {
    const abs = path.join(REPO_ROOT, task.fixturePath);
    assert.equal(fs.existsSync(abs), true, `Missing fixture directory for ${task.id}: ${abs}`);
    assert.equal(fs.existsSync(path.join(abs, "index.html")), true, `Missing index.html for ${task.id}`);
  }
  assert.equal(getBenchmarkTask("mp-saas-website").requiredRoutes.length, 3);
  assert.equal(validateTaskDefinition({ id: "bad" }).valid, false);
});

test("resolveViewports supports all 6 viewport classes and rejects invalid specs", () => {
  const full = resolveViewports("full");
  assert.equal(full.viewports.length, 6);
  const custom = resolveViewports("small-mobile,1280x800");
  assert.equal(custom.viewports.length, 2);
  assert.throws(() => resolveViewports("99999x10"));
});

test("scoring model excludes UNAVAILABLE dimensions (never 0) and caps critical failures at 45", () => {
  const partial = scoreTaskEvaluation({
    routeReport: { status: "EVALUATED", requiredCount: 1, passedCount: 1, primaryRouteFailed: false },
    functionalReport: { status: "EVALUATED", totalChecks: 3, passedChecks: 3, failedChecks: 0, criticalFailures: 0 },
    responsiveReport: { status: "EVALUATED", totalChecks: 3, overflowCount: 0, clippedCount: 0, viewportsTested: 3, screenshotsCaptured: 3 },
    accessibilityReport: { status: "EVALUATED", wcagContrastFailures: 0, blockerCount: 0, criticalCount: 0, majorCount: 0, evaluatedPairs: 6 },
    performanceReport: { status: "EVALUATED", consoleErrorCount: 0, networkErrorCount: 0, resourceCount: 3 },
    briefReport: { status: "EVALUATED", score: 100, checkedRequirements: 5 },
    visualReport: { status: "UNAVAILABLE", reason: "No critic report" },
  });
  assert.equal(partial.overallScore, 100);
  assert.equal(partial.incompleteEvaluation, true);
  assert.equal(partial.dimensions.visualQuality.score, null);
  assert.equal(partial.dimensions.visualQuality.status, "UNAVAILABLE");
  assert.ok(partial.unavailableDimensions.includes("visualQuality"));

  const capped = scoreTaskEvaluation({
    routeReport: { status: "EVALUATED", requiredCount: 1, passedCount: 1, primaryRouteFailed: false },
    functionalReport: { status: "EVALUATED", totalChecks: 2, passedChecks: 1, failedChecks: 1, criticalFailures: 1 },
    responsiveReport: { status: "EVALUATED", totalChecks: 3, overflowCount: 0, clippedCount: 0 },
    accessibilityReport: { status: "EVALUATED", wcagContrastFailures: 0, blockerCount: 0 },
    performanceReport: { status: "EVALUATED", consoleErrorCount: 0, networkErrorCount: 0 },
    briefReport: { status: "EVALUATED", score: 90, checkedRequirements: 4 },
    visualReport: { status: "EVALUATED", visualQualityScore: 98, confidence: "HIGH", evaluatorCount: 1 },
  });
  assert.equal(capped.criticalFailureCapApplied, true);
  assert.equal(capped.overallScore, CRITICAL_FAILURE_CAP);
  assert.ok(capped.capReasons.length >= 1);
});

test("evaluateVisualEvidence never fabricates aesthetic scores and measures multi-run spread", () => {
  const task = getBenchmarkTask("mkt-saas-landing");
  const unavail = evaluateVisualEvidence({ task, screenshots: [], visualEvalReports: [] });
  assert.equal(unavail.status, "UNAVAILABLE");
  assert.equal(unavail.visualQualityScore, null);

  const multi = evaluateVisualEvidence({
    task,
    screenshots: [],
    visualEvalReports: [
      { visualQualityScore: 60, distinctivenessScore: 55, confidence: "MEDIUM" },
      { visualQualityScore: 84, distinctivenessScore: 75, confidence: "MEDIUM" },
    ],
  });
  assert.equal(multi.status, "EVALUATED");
  assert.equal(multi.visualQualityScore, 72);
  assert.equal(multi.scoreSpread, 24);
  assert.equal(multi.unstableScoring, true);
});

test("evaluateBriefAdherence categorizes missing vs incorrect requirements honestly", () => {
  const task = getBenchmarkTask("mkt-saas-landing");
  const res = evaluateBriefAdherence({
    task,
    testedRoutes: ["/"],
    routeTexts: { "/": "telemetry pricing faq" },
    functionalChecks: [
      { id: "billing-toggle", status: "PASSED" },
      { id: "faq-expand", status: "FAILED", failureType: "ELEMENT_NOT_FOUND", message: "missing" },
      { id: "waitlist-invalid", status: "FAILED", failureType: "TIMEOUT", message: "no msg" },
    ],
  });
  assert.equal(res.status, "EVALUATED");
  assert.ok(res.missingRequirements.some((m) => m.includes("waitlist")));
  assert.ok(res.missingRequirements.some((m) => m.includes("faq-expand")));
  assert.ok(res.incorrectRequirements.some((m) => m.includes("waitlist-invalid")));
});
