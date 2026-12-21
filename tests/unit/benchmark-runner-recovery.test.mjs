import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { hashFileSha256, writeJsonAtomic } from "../../skills/formforge/scripts/lib/core/io.mjs";
import { validateEnvelope } from "../../skills/formforge/scripts/lib/core/schema.mjs";
import { prepareIsolatedWorkspace } from "../../benchmarks/lib/isolation.mjs";
import { compareRuns, loadBenchmarkRun, runBenchmarkSuite } from "../../benchmarks/lib/runner.mjs";
import { listCompetitors, runCompetitorComparison } from "../../benchmarks/lib/competitors.mjs";
import { writeBenchmarkReports } from "../../benchmarks/lib/reporter.mjs";
import { getBenchmarkTask, REPO_ROOT } from "../../benchmarks/lib/tasks.mjs";
import { EVALUATOR_VERSION } from "../../benchmarks/lib/evaluators.mjs";
import { SCORING_VERSION } from "../../benchmarks/lib/scoring.mjs";
import { runBenchmarkCommand } from "../../benchmarks/lib/cli.mjs";

test("prepareIsolatedWorkspace never mutates original source directory", () => {
  const src = fs.mkdtempSync(path.join(os.tmpdir(), "ff-b1-src-"));
  const runDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-b1-run-"));
  try {
    const file = path.join(src, "index.html");
    fs.writeFileSync(file, "<h1>Original</h1>\n", "utf8");
    const origSha = hashFileSha256(file);

    const ws = prepareIsolatedWorkspace({ sourceDir: src, runDir, label: "iso-test" });
    fs.writeFileSync(path.join(ws, "index.html"), "<h1>Mutated</h1>\n", "utf8");

    assert.equal(hashFileSha256(file), origSha);
  } finally {
    fs.rmSync(src, { recursive: true, force: true });
    fs.rmSync(runDir, { recursive: true, force: true });
  }
});

test("resumable run skips already-completed tasks and preserves open-ended brief honesty", async () => {
  const tmpRun = fs.mkdtempSync(path.join(os.tmpdir(), "ff-b1-resume-"));
  try {
    // Seed a partial checkpoint containing one completed open-ended task
    writeJsonAtomic(path.join(tmpRun, "run.json"), {
      schemaVersion: "1.0.0",
      evaluatorVersion: EVALUATOR_VERSION,
      scoringVersion: SCORING_VERSION,
      runId: "resume-seed",
      tasks: [
        {
          taskId: "mkt-devtools-landing",
          category: "marketing",
          kind: "open-ended-brief",
          title: "Seeded Brief",
          status: "BRIEF_ONLY_NOT_GENERATED",
          executionMode: "STATIC_ONLY",
          score: null,
          screenshots: [],
        },
      ],
    });
    const res = await runBenchmarkSuite({
      taskId: "mkt-devtools-landing",
      outDir: tmpRun,
      resumeRunId: "resume-seed",
      viewportPreset: "quick",
    });
    assert.equal(res.manifest.status, "COMPLETED");
    assert.equal(res.manifest.tasks[0].status, "BRIEF_ONLY_NOT_GENERATED");
    assert.equal(res.manifest.resourceReport.tasksReusedFromCheckpoint, 1);

    const reports = writeBenchmarkReports(res.manifest, tmpRun);
    assert.equal(fs.existsSync(reports.mdPath), true);
    assert.equal(fs.existsSync(reports.htmlPath), true);
    assert.match(fs.readFileSync(reports.mdPath, "utf8"), /UNAVAILABLE/);
  } finally {
    fs.rmSync(tmpRun, { recursive: true, force: true });
  }
});

test("compareRuns computes per-task deltas accurately and reports UNAVAILABLE competitors honestly", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-b1-cmp-"));
  try {
    const runADir = path.join(tmpDir, "run-a");
    const runBDir = path.join(tmpDir, "run-b");
    writeJsonAtomic(path.join(runADir, "run.json"), {
      schemaVersion: "1.0.0",
      runId: "run-a",
      formforgeVersion: "6.0.0-alpha.7",
      summary: { meanOverallScore: 72.5 },
      tasks: [{ taskId: "mkt-saas-landing", status: "COMPLETED", score: { overallScore: 70 } }],
    });
    writeJsonAtomic(path.join(runBDir, "run.json"), {
      schemaVersion: "1.0.0",
      runId: "run-b",
      formforgeVersion: "6.0.0-beta.1",
      summary: { meanOverallScore: 88.5 },
      tasks: [{ taskId: "mkt-saas-landing", status: "COMPLETED", score: { overallScore: 90 } }],
    });

    const cmp = compareRuns(runADir, runBDir);
    assert.equal(cmp.meanDelta, 16);
    assert.equal(cmp.taskDeltas[0].delta, 20);
    assert.equal(loadBenchmarkRun(runADir).manifest.runId, "run-a");

    const comps = listCompetitors();
    assert.ok(comps.some((c) => c.id === "v0-vercel" && c.locallyExecutable === false));

    const compRes = await runCompetitorComparison({
      task: getBenchmarkTask("mkt-saas-landing"),
      track: "equal-budget",
      outDir: path.join(tmpDir, "comp-out"),
      viewports: [{ label: "desktop", width: 1440, height: 900 }],
    });
    const v0 = compRes.comparators.find((c) => c.id === "v0-vercel");
    assert.equal(v0.status, "UNAVAILABLE_IN_LOCAL_ENV");
    assert.equal(v0.overallScore, null);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("benchmark CLI emits valid Envelope v1.1.0 via runBenchmarkCommand, scripts/formforge.mjs, and tools/benchmark.mjs", async () => {
  let stdout = "";
  const code = await runBenchmarkCommand(["list", "--competitors"], {
    stdout: { write: (s) => { stdout += String(s); } },
    stderr: { write: () => {} },
  });
  assert.equal(code, 0);
  const env = JSON.parse(stdout.trim());
  assert.equal(validateEnvelope(env).valid, true);
  const payload = env.offloaded && env.artifactPath
    ? JSON.parse(fs.readFileSync(env.artifactPath, "utf8"))
    : env.data;
  assert.equal(env.data.count, 22);
  assert.ok(payload.competitors.length >= 6);

  // Root forwarder integration (portable ff.mjs remains exact 9 commands)
  const fwd = spawnSync(process.execPath, [path.join(REPO_ROOT, "scripts/formforge.mjs"), "benchmark", "list", "--fixture-only"], { encoding: "utf8" });
  assert.equal(fwd.status, 0);
  const fwdEnv = JSON.parse(fwd.stdout.trim());
  assert.equal(validateEnvelope(fwdEnv).valid, true);
  assert.equal(fwdEnv.data.count, 6);

  // Invalid subcommand returns BAD_ARGS exit 2
  const bad = spawnSync(process.execPath, [path.join(REPO_ROOT, "tools/benchmark.mjs"), "bogus-sub"], { encoding: "utf8" });
  assert.equal(bad.status, 2);
  assert.equal(JSON.parse(bad.stdout.trim()).data.error.code, "BAD_ARGS");
});
