/**
 * Formforge v6.0.0-beta.4 REAL Chromium adversarial acceptance suite.
 *
 * Verifies:
 * - BLK-005 fix: uppercase RESPONSIVE_HORIZONTAL_OVERFLOW is counted in overflowCount (>= 1)
 *   on both mkt-saas-landing-initial and mkt-saas-landing-regressed.
 * - Repeated evaluation stability: 2 consecutive real-Chromium evaluations produce 0.0 score variance.
 * - Transparent non-blind comparison: Formforge fixture vs generic baseline fixture deltas.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { evaluateProjectInBrowser } from "../../benchmarks/lib/evaluators.mjs";
import { scoreTaskEvaluation } from "../../benchmarks/lib/scoring.mjs";
import { getBenchmarkTask } from "../../benchmarks/lib/tasks.mjs";
import { prepareIsolatedWorkspace } from "../../benchmarks/lib/isolation.mjs";
import { resolveViewports } from "../../benchmarks/lib/viewports.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../..");

test("Beta.4 REAL Chromium acceptance: BLK-005 overflow detection, repeated scoring stability, and transparent non-blind comparison", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ff-b4-acc-"));
  const { viewports } = resolveViewports("quick");
  const task = getBenchmarkTask("mkt-saas-landing");

  try {
    // 1. BLK-005: initial variant must report overflowCount >= 1 AND wcagContrastFailures >= 1
    const initWs = prepareIsolatedWorkspace({
      sourceDir: path.join(REPO_ROOT, "benchmarks/fixtures/variants/mkt-saas-landing-initial"),
      runDir: tmp,
      label: "initial-overflow",
    });
    const initEval = await evaluateProjectInBrowser({ projectDir: initWs, task, viewports, outDir: path.join(tmp, "initial") });
    assert.ok(initEval.responsiveReport.overflowCount >= 1, `Expected overflowCount >= 1 on mkt-saas-landing-initial, got ${initEval.responsiveReport.overflowCount}`);
    assert.ok(initEval.accessibilityReport.wcagContrastFailures >= 1, "Expected contrast failures on initial variant");

    // 2. BLK-005: regressed variant must report overflowCount >= 1 AND wcagContrastFailures >= 1
    const regWs = prepareIsolatedWorkspace({
      sourceDir: path.join(REPO_ROOT, "benchmarks/fixtures/variants/mkt-saas-landing-regressed"),
      runDir: tmp,
      label: "regressed-overflow",
    });
    const regEval = await evaluateProjectInBrowser({ projectDir: regWs, task, viewports, outDir: path.join(tmp, "regressed") });
    assert.ok(regEval.responsiveReport.overflowCount >= 1, `Expected overflowCount >= 1 on mkt-saas-landing-regressed, got ${regEval.responsiveReport.overflowCount}`);
    assert.ok(regEval.accessibilityReport.wcagContrastFailures >= 1, "Expected contrast failures on regressed variant");

    // 3. Repeated evaluation stability on healthy mkt-saas-landing (0.0 score variance)
    const healthyWs = prepareIsolatedWorkspace({
      sourceDir: path.join(REPO_ROOT, task.fixturePath),
      runDir: tmp,
      label: "stability-healthy",
    });
    const run1 = scoreTaskEvaluation(await evaluateProjectInBrowser({ projectDir: healthyWs, task, viewports, outDir: path.join(tmp, "stab-1") }));
    const run2 = scoreTaskEvaluation(await evaluateProjectInBrowser({ projectDir: healthyWs, task, viewports, outDir: path.join(tmp, "stab-2") }));
    assert.equal(run1.overallScore, run2.overallScore, `Expected deterministic repeated score, got ${run1.overallScore} vs ${run2.overallScore}`);

    // 4. Transparent non-blind comparison against generic single-shot baseline
    const baseWs = prepareIsolatedWorkspace({
      sourceDir: path.join(REPO_ROOT, "benchmarks/fixtures/variants/mkt-saas-landing-baseline-generic"),
      runDir: tmp,
      label: "generic-baseline",
    });
    const baseScore = scoreTaskEvaluation(await evaluateProjectInBrowser({ projectDir: baseWs, task, viewports, outDir: path.join(tmp, "baseline") }));
    assert.ok(run1.overallScore > baseScore.overallScore, `Expected Formforge fixture (${run1.overallScore}) > generic baseline (${baseScore.overallScore})`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
