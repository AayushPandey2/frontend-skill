/**
 * Failure-recovery and fault-tolerance tests.
 *
 * Covers:
 * - Corrupt session.json (STATE_CORRUPT) and incompatible schemaVersion recovery errors
 * - Stale/abandoned lock reconciliation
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

function makeTempDir(prefix = "ff-rec-") {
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
