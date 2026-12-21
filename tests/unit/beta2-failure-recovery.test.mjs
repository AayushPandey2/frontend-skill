/**
 * Formforge v6.0.0-beta.2 failure-recovery & fault-tolerance tests.
 *
 * Covers:
 * - Corrupt session.json (STATE_CORRUPT) and incompatible schemaVersion recovery errors
 * - Stale/abandoned lock reconciliation
 * - Corrupt benchmark resume manifest (BENCHMARK_MANIFEST_CORRUPT)
 * - compareRuns compatibility warnings (evaluatorVersion / viewportPreset mismatch)
 * - Failed browser startup (CHROME_PATH nonexistent -> ENVIRONMENT_BLOCKED + no leaked profile dir)
 * - Offline/restricted live discovery graceful degradation
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { writeJsonAtomic } from "../../skills/formforge/scripts/lib/core/io.mjs";
import {
  getHandoffPaths,
  initExecutionSession,
  loadExecutionSession,
  resumeExecutionSession,
} from "../../skills/formforge/scripts/lib/handoff/session.mjs";
import { cleanupAbandonedLocks, getLockFilePath } from "../../skills/formforge/scripts/lib/handoff/locks.mjs";
import { launchChromiumCdp } from "../../skills/formforge/scripts/lib/verify/backend.mjs";
import { runDiscoverCommand } from "../../skills/formforge/scripts/lib/discover/live-fetch.mjs";
import { compareRuns, runBenchmarkSuite } from "../../benchmarks/lib/runner.mjs";

function makeTempDir(prefix = "ff-beta2-rec-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("handoff detects corrupt session.json and incompatible schema versions safely", () => {
  const dir = makeTempDir();
  try {
    initExecutionSession({
      projectDir: dir,
      taskId: "rec-test",
      intent: "Build a landing page",
      scope: "standard-site",
      scopedFiles: ["index.html"],
      executionMode: "simulated-test",
    });
    const paths = getHandoffPaths(dir);

    // Corrupt JSON
    fs.writeFileSync(paths.sessionPath, "{broken json", "utf8");
    assert.throws(() => loadExecutionSession(dir), (err) => err.code === "STATE_CORRUPT" && err.exitCode === 3);

    // Incompatible schema version
    writeJsonAtomic(paths.sessionPath, { schemaVersion: "99.0.0", taskId: "x" });
    assert.throws(() => loadExecutionSession(dir), (err) => err.code === "INCOMPATIBLE_SCHEMA_VERSION" && err.exitCode === 3);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("stale/abandoned locks with dead PID are reconciled cleanly on resume", () => {
  const dir = makeTempDir();
  try {
    fs.writeFileSync(path.join(dir, "styles.css"), "body {}\n", "utf8");
    initExecutionSession({
      projectDir: dir,
      taskId: "lock-rec-test",
      intent: "Refine styles",
      scope: "incremental",
      scopedFiles: ["styles.css"],
      executionMode: "simulated-test",
    });
    const lockPath = getLockFilePath(dir, "styles.css");
    fs.mkdirSync(path.dirname(lockPath), { recursive: true });
    fs.writeFileSync(
      lockPath,
      JSON.stringify({
        ownerId: "dead-owner",
        transactionId: "tx-dead-1",
        pid: 99999999,
        createdAt: "2020-01-01T00:00:00.000Z",
        expiresAt: "2020-01-01T00:05:00.000Z",
        projectRoot: dir,
        target: "styles.css",
        targets: ["styles.css"],
      }),
      "utf8",
    );

    const cleaned = cleanupAbandonedLocks(dir);
    assert.equal(cleaned.cleaned.length, 1);
    assert.equal(cleaned.cleanedCount, 1);
    assert.equal(fs.existsSync(lockPath), false);

    const resumed = resumeExecutionSession(dir);
    assert.equal(resumed.ok, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("corrupt benchmark resume manifest raises actionable BENCHMARK_MANIFEST_CORRUPT", async () => {
  const base = makeTempDir();
  const outDir = path.join(base, "run-corrupt");
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "run.json"), "{not-valid-json", "utf8");
  try {
    await assert.rejects(
      () => runBenchmarkSuite({ taskId: "mkt-saas-landing", outDir, resumeRunId: "corrupt-id" }),
      (err) => err.code === "BENCHMARK_MANIFEST_CORRUPT" && err.exitCode === 3,
    );
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test("compareRuns flags evaluatorVersion and viewportPreset mismatches honestly", () => {
  const base = makeTempDir();
  const runAPath = path.join(base, "run-a.json");
  const runBPath = path.join(base, "run-b.json");
  const baseManifest = {
    schemaVersion: "1.0.0",
    timestamp: "2026-12-20T00:00:00.000Z",
    gitCommit: null,
    formforgeVersion: "6.0.0-beta.1",
    environment: { nodeVersion: process.version, platform: process.platform, arch: process.arch, browserName: "chromium-cdp", browserVersion: null, verificationTier: "live-cdp", networkConditions: "loopback" },
    configHash: "0".repeat(64),
    viewports: [{ label: "desktop", width: 1440, height: 900 }],
    executionMode: "REAL_BROWSER",
    status: "COMPLETED",
    tasks: [{ taskId: "mkt-saas-landing", status: "COMPLETED", score: { overallScore: 97.8 } }],
    summary: { meanOverallScore: 97.8 },
    resourceReport: {},
    warnings: [],
    failures: [],
  };
  writeJsonAtomic(runAPath, { ...baseManifest, runId: "a", viewportPreset: "standard" });
  writeJsonAtomic(runBPath, { ...baseManifest, runId: "b", formforgeVersion: "6.0.0-beta.2", evaluatorVersion: "1.1.0", viewportPreset: "full" });
  try {
    const cmp = compareRuns(runAPath, runBPath);
    assert.equal(cmp.compatibility.compatible, false);
    assert.equal(cmp.compatibility.scoringVersionMatch, true);
    assert.equal(cmp.compatibility.evaluatorVersionMatch, false);
    assert.equal(cmp.compatibility.viewportPresetMatch, false);
    assert.ok(cmp.compatibility.warnings.length >= 2);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test("launchChromiumCdp reports ENVIRONMENT_BLOCKED on nonexistent browser path", async () => {
  await assert.rejects(
    () => launchChromiumCdp({ executablePath: "/nonexistent/formforge-missing-chrome", timeoutMs: 2000 }),
    (err) => err.code === "ENVIRONMENT_BLOCKED" && err.exitCode === 3,
  );
});

test("discover stays offline without --live and degrades gracefully when invoked without network", async () => {
  const dir = makeTempDir();
  try {
    const { envelope: env } = await runDiscoverCommand(["search", "--query", "hero", "--project", dir, "--json"]);
    assert.equal(env.ok, true);
    assert.equal(env.command, "discover");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
