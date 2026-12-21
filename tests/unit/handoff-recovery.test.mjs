import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { hashBufferSha256 } from "../../skills/formforge/scripts/lib/core/io.mjs";
import { acquireLocks, getLockFilePath } from "../../skills/formforge/scripts/lib/handoff/locks.mjs";
import {
  createSessionCheckpoint,
  getHandoffPaths,
  initExecutionSession,
  loadExecutionSession,
  resumeExecutionSession,
  saveExecutionSession,
} from "../../skills/formforge/scripts/lib/handoff/session.mjs";

function makeTempProject(prefix = "ff-alpha7-rec-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  fs.mkdirSync(path.join(dir, "src"), { recursive: true });
  fs.writeFileSync(path.join(dir, "src/styles.css"), ":root { --bg: #fff; }\n", "utf8");
  fs.writeFileSync(path.join(dir, "index.html"), "<!doctype html><html><body><h1>Hi</h1></body></html>\n", "utf8");
  return dir;
}

test("normal checkpoint and resume reconstructs compact role-specific context packages", () => {
  const dir = makeTempProject();
  try {
    const init = initExecutionSession({
      projectDir: dir,
      taskId: "task-rec-ok",
      intent: "Build portfolio site",
      scopedFiles: ["src/styles.css", "index.html"],
      requirements: ["Preserve readability", "Zero horizontal overflow"],
    });
    const cp = createSessionCheckpoint(dir, { label: "mid-build" });
    assert.ok(fs.existsSync(cp.checkpointPath));

    const resumed = resumeExecutionSession(dir, { checkpointId: cp.checkpointId });
    assert.equal(resumed.ok, true);
    assert.equal(resumed.recovery.resumedFromCheckpoint, cp.checkpointId);
    assert.equal(resumed.builderContext.role, "builder");
    assert.equal(resumed.criticContext.role, "critic");
    assert.deepEqual(resumed.builderContext.scopedFiles, ["src/styles.css", "index.html"]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("handles corrupted state and incompatible schema versions safely without crashing", () => {
  const dir = makeTempProject();
  try {
    const paths = getHandoffPaths(dir);
    fs.mkdirSync(paths.handoffRoot, { recursive: true });
    fs.writeFileSync(paths.sessionPath, "{not-valid-json", "utf8");

    const corrupt = resumeExecutionSession(dir);
    assert.equal(corrupt.ok, false);
    assert.equal(corrupt.code, "STATE_CORRUPT");
    assert.equal(corrupt.exitCode, 3);

    fs.writeFileSync(paths.sessionPath, JSON.stringify({ schemaVersion: "9.9.9" }), "utf8");
    const incompat = resumeExecutionSession(dir);
    assert.equal(incompat.ok, false);
    assert.equal(incompat.code, "INCOMPATIBLE_SCHEMA_VERSION");
    assert.equal(incompat.exitCode, 3);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("cleans confirmed abandoned locks while preserving active locks", () => {
  const dir = makeTempProject();
  try {
    initExecutionSession({ projectDir: dir, taskId: "task-locks", scopedFiles: ["src/styles.css"] });

    // Create an abandoned lock referencing a nonexistent PID
    const staleLockPath = getLockFilePath(dir, "index.html");
    fs.mkdirSync(path.dirname(staleLockPath), { recursive: true });
    fs.writeFileSync(
      staleLockPath,
      JSON.stringify({
        ownerId: "dead-owner",
        transactionId: "tx-dead",
        pid: 99999999,
        createdAt: "2020-01-01T00:00:00.000Z",
        expiresAt: "2020-01-01T00:05:00.000Z",
        target: "index.html",
      }),
      "utf8",
    );

    const res1 = resumeExecutionSession(dir);
    assert.equal(res1.recovery.staleLocksCleaned, 1);
    assert.equal(fs.existsSync(staleLockPath), false);

    // Acquire an ACTIVE lock on src/styles.css (current PID)
    const active = acquireLocks({
      projectDir: dir,
      targets: ["src/styles.css"],
      transactionId: "tx-live",
      ownerId: "live-owner",
    });
    const res2 = resumeExecutionSession(dir);
    assert.equal(res2.ok, false);
    assert.equal(res2.session.state, "BLOCKED");
    assert.equal(res2.recovery.blockingLocks.length, 1);
    assert.equal(fs.existsSync(active.lockPaths[0]), true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("detects modified files, changed Git HEAD, already-applied patches, and missing/interrupted evidence", () => {
  const dir = makeTempProject();
  try {
    spawnSync("git", ["init"], { cwd: dir });
    spawnSync("git", ["config", "user.email", "test@example.com"], { cwd: dir });
    spawnSync("git", ["config", "user.name", "Test User"], { cwd: dir });
    spawnSync("git", ["add", "."], { cwd: dir });
    spawnSync("git", ["commit", "-m", "initial"], { cwd: dir });

    const init = initExecutionSession({
      projectDir: dir,
      taskId: "task-drift",
      scopedFiles: ["src/styles.css", "index.html"],
    });

    // Simulate pending patch whose target file is already at expectedOutputSha256
    const updatedCss = ":root { --bg: #f8fafc; }\n";
    fs.writeFileSync(path.join(dir, "src/styles.css"), updatedCss, "utf8");
    const expectedHash = hashBufferSha256(Buffer.from(updatedCss, "utf8"));

    saveExecutionSession(dir, {
      ...init.session,
      pendingPatches: [
        {
          proposalId: "prop-already",
          issueId: "ISS-1",
          targets: [{ path: "src/styles.css", expectedOutputSha256: expectedHash }],
        },
      ],
      browserEvidence: [
        { path: ".formforge/evidence/missing-shot.png", status: "CAPTURED" },
      ],
    });

    // Create a second git commit to change HEAD
    fs.writeFileSync(path.join(dir, "README.md"), "new commit\n", "utf8");
    spawnSync("git", ["add", "README.md"], { cwd: dir });
    spawnSync("git", ["commit", "-m", "second"], { cwd: dir });

    const res = resumeExecutionSession(dir);
    assert.equal(res.ok, false);
    assert.equal(res.session.state, "BLOCKED");
    assert.equal(res.recovery.gitHeadChanged, true);
    assert.equal(res.recovery.modifiedFiles.length, 1);
    assert.equal(res.recovery.modifiedFiles[0].path, "src/styles.css");
    assert.equal(res.recovery.alreadyAppliedPatchesSkipped, 1);
    assert.equal(res.recovery.browserEvidenceStatus, "MISSING_ARTIFACTS");
    // External file edit was NEVER overwritten
    assert.equal(fs.readFileSync(path.join(dir, "src/styles.css"), "utf8"), updatedCss);

    // Acknowledging drift transitions safely to BROWSER_INSPECTION (since evidence is missing)
    const ack = resumeExecutionSession(dir, { acknowledgeDrift: true });
    assert.equal(ack.ok, true);
    assert.equal(ack.session.state, "BROWSER_INSPECTION");

    // Interrupted browser session also triggers BROWSER_INSPECTION
    const loaded = loadExecutionSession(dir).session;
    saveExecutionSession(dir, {
      ...loaded,
      browserEvidence: [{ path: "index.html", status: "INTERRUPTED" }],
    });
    const interrupted = resumeExecutionSession(dir, { acknowledgeDrift: true });
    assert.equal(interrupted.recovery.browserEvidenceStatus, "INTERRUPTED_SESSION");
    assert.equal(interrupted.session.state, "BROWSER_INSPECTION");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
