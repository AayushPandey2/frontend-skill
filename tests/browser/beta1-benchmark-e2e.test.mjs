import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { detectBrowser } from "../../skills/formforge/scripts/lib/doctor/env-check.mjs";
import { REPO_ROOT, getBenchmarkTask } from "../../benchmarks/lib/tasks.mjs";
import { resolveViewports } from "../../benchmarks/lib/viewports.mjs";
import { runBenchmarkSuite } from "../../benchmarks/lib/runner.mjs";
import { runRefinementBenchmark } from "../../benchmarks/lib/refinement.mjs";
import { runCompetitorComparison } from "../../benchmarks/lib/competitors.mjs";
import { writeBenchmarkReports } from "../../benchmarks/lib/reporter.mjs";

const browserAvailable = Boolean(detectBrowser()?.executablePath);

test("Beta.1 REAL Chromium E2E: multi-route evaluation, refinement effectiveness, regression halt, and Track A baseline comparison", { skip: !browserAvailable }, async () => {
  const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), "ff-beta1-e2e-"));
  try {
    const viewports = resolveViewports("standard").viewports;

    // 1. Multi-route controlled fixture evaluation (mp-saas-website: /, /pricing.html, /docs.html)
    const mpRun = await runBenchmarkSuite({
      taskId: "mp-saas-website",
      viewportPreset: "standard",
      outDir: path.join(tmpOut, "mp-run"),
    });
    assert.equal(mpRun.manifest.executionMode, "REAL_BROWSER");
    const mpTask = mpRun.manifest.tasks[0];
    assert.equal(mpTask.routeReport.passedCount, 3);
    assert.equal(mpTask.functionalReport.passedChecks, 3);
    assert.equal(mpTask.responsiveReport.overflowCount, 0);
    assert.equal(mpTask.screenshots.length, 9); // 3 routes * 3 viewports
    assert.equal(mpTask.score.dimensions.visualQuality.status, "UNAVAILABLE");
    assert.ok(mpTask.score.overallScore >= 85, `Expected strong multi-route score, got ${mpTask.score.overallScore}`);

    // 2. Real refinement effectiveness benchmark on mkt-saas-landing-initial -> patched -> verified + regression halt
    const mktTask = getBenchmarkTask("mkt-saas-landing");
    const refRes = await runRefinementBenchmark({
      task: mktTask,
      initialDir: path.join(REPO_ROOT, mktTask.variants.initial),
      regressedDir: path.join(REPO_ROOT, mktTask.variants.regressed),
      outDir: path.join(tmpOut, "refinement"),
      viewports,
    });
    assert.equal(refRes.executionMode, "REAL_BROWSER");
    assert.equal(refRes.patchCommitted, true);
    assert.ok(refRes.initialDefects.total > refRes.refinedDefects.total, `Expected defect reduction (${refRes.initialDefects.total} -> ${refRes.refinedDefects.total})`);
    assert.equal(refRes.defectsIntroduced, 0);
    assert.equal(refRes.convergedAppropriately, true);
    assert.equal(refRes.regressionCheck.haltedAppropriately, true);
    assert.equal(refRes.resourceReport.measuredConsumption.modelInputTokens, "UNAVAILABLE");
    assert.ok(refRes.comparisonContactSheet && fs.existsSync(refRes.comparisonContactSheet));
    assert.match(refRes.sealSha256, /^[a-f0-9]{64}$/);

    // 3. Track A equal-budget comparison: Formforge fixture vs generic baseline (+ honest UNAVAILABLE SaaS entries)
    const cmpRes = await runCompetitorComparison({
      task: mktTask,
      track: "equal-budget",
      formforgeDir: path.join(REPO_ROOT, mktTask.fixturePath),
      baselineDir: path.join(REPO_ROOT, mktTask.variants.baseline),
      outDir: path.join(tmpOut, "competitors"),
      viewports,
    });
    const ffEntry = cmpRes.comparators.find((c) => c.id === "formforge-v6-adaptive");
    const baseEntry = cmpRes.comparators.find((c) => c.id === "baseline-generic-workflow");
    const v0Entry = cmpRes.comparators.find((c) => c.id === "v0-vercel");
    assert.equal(ffEntry.status, "EVALUATED_REAL_BROWSER");
    assert.equal(baseEntry.status, "EVALUATED_REAL_BROWSER");
    assert.equal(v0Entry.status, "UNAVAILABLE_IN_LOCAL_ENV");
    assert.ok(ffEntry.overallScore > baseEntry.overallScore, `Expected Formforge (${ffEntry.overallScore}) > generic baseline (${baseEntry.overallScore})`);
    assert.ok(cmpRes.sideBySideSheet && fs.existsSync(cmpRes.sideBySideSheet));

    // 4. Reports written cleanly
    const reports = writeBenchmarkReports(mpRun.manifest, path.join(tmpOut, "mp-run"));
    assert.equal(fs.existsSync(reports.mdPath), true);
    assert.equal(fs.existsSync(reports.htmlPath), true);
  } finally {
    fs.rmSync(tmpOut, { recursive: true, force: true });
  }
});
