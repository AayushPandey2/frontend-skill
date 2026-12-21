/**
 * Formforge v6.0.0-beta.2 REAL Chromium regression corpus suite.
 *
 * Exercises benchmarks/regression-corpus/manifest.json against live CDP Chromium:
 * - Confirms browserVersion and nested perf telemetry (transferBytes, domContentLoadedMs, loadMs, cls, resourceCount) are populated.
 * - Verifies healthy multi-route baseline passes with history.back() === true.
 * - Verifies broken-interaction-runtime triggers consoleErrorCount >= 1, failedChecks >= 1, and criticalFailureCapApplied === true (score <= 45).
 * - Verifies broken-route-and-asset catches missing /pricing.html route and 404 image network error.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { evaluateProjectInBrowser } from "../../benchmarks/lib/evaluators.mjs";
import { scoreTaskEvaluation } from "../../benchmarks/lib/scoring.mjs";
import { resolveViewports } from "../../benchmarks/lib/viewports.mjs";
import { getBenchmarkTask } from "../../benchmarks/lib/tasks.mjs";
import { prepareIsolatedWorkspace } from "../../benchmarks/lib/isolation.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../..");

test("Beta.2 REAL Chromium regression corpus verifies telemetry, browserVersion, healthy multi-route, runtime crash cap, and broken route/asset detection", async () => {
  const corpus = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "benchmarks/regression-corpus/manifest.json"), "utf8"));
  assert.ok(Array.isArray(corpus.cases) && corpus.cases.length >= 8);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ff-beta2-corpus-"));
  const { viewports } = resolveViewports("quick");

  try {
    // 1. Healthy multi-route baseline + browserVersion + perf telemetry
    const healthyCase = corpus.cases.find((c) => c.id === "reg-healthy-multiroute");
    const healthyTask = getBenchmarkTask(healthyCase.taskId);
    const healthyWs = prepareIsolatedWorkspace({
      sourceDir: path.join(REPO_ROOT, healthyCase.sourcePath),
      runDir: tmp,
      label: healthyCase.id,
    });
    const healthyEval = await evaluateProjectInBrowser({
      projectDir: healthyWs,
      task: healthyTask,
      viewports,
      outDir: path.join(tmp, healthyCase.id),
    });
    assert.equal(healthyEval.executionMode, "REAL_BROWSER");
    assert.equal(healthyEval.ok, true);
    assert.equal(healthyEval.routeReport.historyBackVerified, true);
    assert.equal(healthyEval.responsiveReport.overflowCount, 0);
    assert.equal(healthyEval.performanceReport.consoleErrorCount, 0);
    assert.equal(healthyEval.performanceReport.networkErrorCount, 0);
    assert.ok(typeof healthyEval.environment.browserVersion === "string" && healthyEval.environment.browserVersion.length > 0, `Expected browserVersion string, got ${healthyEval.environment.browserVersion}`);
    assert.equal(typeof healthyEval.performanceReport.transferBytes, "number");
    assert.equal(typeof healthyEval.performanceReport.domContentLoadedMs, "number");
    assert.equal(typeof healthyEval.performanceReport.loadMs, "number");
    assert.equal(typeof healthyEval.performanceReport.cls, "number");
    assert.equal(typeof healthyEval.performanceReport.resourceCount, "number");

    // 2. Broken interaction + uncaught ReferenceError -> critical failure cap (<= 45)
    const brokenIxCase = corpus.cases.find((c) => c.id === "reg-broken-interaction-runtime");
    const brokenIxWs = prepareIsolatedWorkspace({
      sourceDir: path.join(REPO_ROOT, brokenIxCase.sourcePath),
      runDir: tmp,
      label: brokenIxCase.id,
    });
    const brokenIxEval = await evaluateProjectInBrowser({
      projectDir: brokenIxWs,
      task: {
        id: brokenIxCase.id,
        title: "Broken Interaction Runtime",
        designBrief: "Regression fixture",
        requiredRoutes: brokenIxCase.requiredRoutes,
        requiredInteractions: brokenIxCase.requiredInteractions,
        visualEvaluationCriteria: ["n/a"],
      },
      viewports,
      outDir: path.join(tmp, brokenIxCase.id),
    });
    const brokenIxScore = scoreTaskEvaluation(brokenIxEval);
    assert.ok(brokenIxEval.functionalReport.failedChecks >= 1, "Expected broken interaction check to fail");
    assert.ok(brokenIxEval.performanceReport.consoleErrorCount >= 1, "Expected uncaught ReferenceError to be recorded");
    assert.equal(brokenIxScore.criticalFailureCapApplied, true);
    assert.ok(brokenIxScore.overallScore <= 45, `Expected capped score <= 45, got ${brokenIxScore.overallScore}`);

    // 3. Broken route & missing 404 image asset
    const brokenRouteCase = corpus.cases.find((c) => c.id === "reg-broken-route-and-asset");
    const brokenRouteWs = prepareIsolatedWorkspace({
      sourceDir: path.join(REPO_ROOT, brokenRouteCase.sourcePath),
      runDir: tmp,
      label: brokenRouteCase.id,
    });
    const brokenRouteEval = await evaluateProjectInBrowser({
      projectDir: brokenRouteWs,
      task: {
        id: brokenRouteCase.id,
        title: "Broken Route and Asset",
        designBrief: "Regression fixture",
        requiredRoutes: brokenRouteCase.requiredRoutes,
        requiredInteractions: [],
        visualEvaluationCriteria: ["n/a"],
      },
      viewports,
      outDir: path.join(tmp, brokenRouteCase.id),
    });
    assert.ok(
      brokenRouteEval.routeReport.failedRoutes.includes("/pricing.html"),
      `Expected /pricing.html in failedRoutes, got ${JSON.stringify(brokenRouteEval.routeReport.failedRoutes)}`,
    );
    assert.ok(brokenRouteEval.performanceReport.networkErrorCount >= 1, `Expected 404 asset network error, got ${brokenRouteEval.performanceReport.networkErrorCount}`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
