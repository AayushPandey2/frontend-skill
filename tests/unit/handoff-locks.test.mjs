import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";

import {
  LOCK_STATUSES,
  acquireLocks,
  cleanupAbandonedLocks,
  getLockFilePath,
  inspectLockStatus,
  releaseLocks,
} from "../../skills/formforge/scripts/lib/handoff/locks.mjs";
import { SKILL_ROOT } from "../../skills/formforge/scripts/lib/core/paths.mjs";

function makeTempProject(t, prefix = "ff-locks-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, "src"), { recursive: true });
  fs.writeFileSync(path.join(dir, "src", "a.css"), ":root { --a: 1; }\n");
  fs.writeFileSync(path.join(dir, "src", "b.css"), ":root { --b: 2; }\n");
  fs.writeFileSync(path.join(dir, "src", "z.css"), ":root { --z: 3; }\n");
  return dir;
}

test("acquireLocks sorts targets deterministically, writes O_EXCL metadata, and releaseLocks cleans matching owner+tx", (t) => {
  const projectDir = makeTempProject(t);
  const handle = acquireLocks({
    projectDir,
    targets: ["src/z.css", "src/a.css", "src/a.css"],
    transactionId: "tx-sort-1",
    ownerId: "owner-1",
    ttlMs: 60_000,
  });

  assert.deepEqual(handle.targets, ["src/a.css", "src/z.css"]);
  assert.equal(handle.lockPaths.length, 2);

  const lockA = JSON.parse(fs.readFileSync(handle.lockPaths[0], "utf8"));
  assert.equal(lockA.ownerId, "owner-1");
  assert.equal(lockA.transactionId, "tx-sort-1");
  assert.equal(lockA.pid, process.pid);
  assert.deepEqual(lockA.targets, ["src/a.css", "src/z.css"]);
  assert.equal(inspectLockStatus(handle.lockPaths[0]), LOCK_STATUSES.ACTIVE);

  const rel = releaseLocks(handle);
  assert.equal(rel.releasedCount, 2);
  assert.equal(fs.existsSync(handle.lockPaths[0]), false);
  assert.equal(fs.existsSync(handle.lockPaths[1]), false);
  assert.equal(inspectLockStatus(handle.lockPaths[0]), LOCK_STATUSES.MISSING);
});

test("acquireLocks rolls back partially acquired locks on contention and throws LOCK_CONTENTION (exit 3)", (t) => {
  const projectDir = makeTempProject(t);

  const tx1 = acquireLocks({
    projectDir,
    targets: ["src/b.css"],
    transactionId: "tx-1",
    ownerId: "owner-1",
  });
  const lockAPath = getLockFilePath(projectDir, "src/a.css");
  const lockBPath = getLockFilePath(projectDir, "src/b.css");
  assert.equal(fs.existsSync(lockBPath), true);

  assert.throws(
    () =>
      acquireLocks({
        projectDir,
        targets: ["src/b.css", "src/a.css"],
        transactionId: "tx-2",
        ownerId: "owner-2",
      }),
    (err) => err.code === "LOCK_CONTENTION" && err.exitCode === 3,
  );

  // src/a.css was sorted before src/b.css, acquired, then rolled back on contention!
  assert.equal(fs.existsSync(lockAPath), false);
  // tx1's lock on src/b.css remains untouched
  assert.equal(fs.existsSync(lockBPath), true);

  releaseLocks(tx1);
});

test("acquireLocks blocks path traversal, symlink escape, and skill-root mutation", (t) => {
  const projectDir = makeTempProject(t);
  const outsideDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-outside-"));
  t.after(() => fs.rmSync(outsideDir, { recursive: true, force: true }));
  const outsideFile = path.join(outsideDir, "secret.css");
  fs.writeFileSync(outsideFile, "body {}");

  const symlinkPath = path.join(projectDir, "src", "escape.css");
  fs.symlinkSync(outsideFile, symlinkPath);

  assert.throws(
    () =>
      acquireLocks({
        projectDir,
        targets: ["../outside.css"],
        transactionId: "tx-esc-1",
        ownerId: "owner-1",
      }),
    (err) => err.code === "PATH_OUTSIDE_PROJECT" && err.exitCode === 3,
  );

  assert.throws(
    () =>
      acquireLocks({
        projectDir,
        targets: ["src/escape.css"],
        transactionId: "tx-esc-2",
        ownerId: "owner-1",
      }),
    (err) => err.code === "PATH_OUTSIDE_PROJECT" && err.exitCode === 3,
  );

  assert.throws(
    () =>
      acquireLocks({
        projectDir,
        targets: [path.join(SKILL_ROOT, "scripts/ff.mjs")],
        transactionId: "tx-skill-1",
        ownerId: "owner-1",
      }),
    (err) => err.code === "SKILL_IMMUTABILITY_VIOLATION" && err.exitCode === 3,
  );
});

test("inspectLockStatus & cleanupAbandonedLocks distinguish ACTIVE, EXPIRED_UNCERTAIN (alive+expired & EPERM), and CONFIRMED_ABANDONED (ESRCH)", (t) => {
  const projectDir = makeTempProject(t);
  const locksDir = path.join(projectDir, ".formforge", "locks");
  fs.mkdirSync(locksDir, { recursive: true });

  // 1. Dead PID -> spawn short-lived node process that exits immediately
  const deadProc = spawnSync(process.execPath, ["-e", "process.exit(0)"]);
  const deadPid = deadProc.pid;
  assert.ok(typeof deadPid === "number" && deadPid > 0);

  const deadLockPath = path.join(locksDir, "dead.lock");
  fs.writeFileSync(
    deadLockPath,
    JSON.stringify({
      ownerId: "o-dead",
      transactionId: "tx-dead",
      pid: deadPid,
      createdAt: new Date(Date.now() - 600_000).toISOString(),
      expiresAt: new Date(Date.now() - 10_000).toISOString(),
      projectRoot: projectDir,
      targets: ["src/a.css"],
    }),
  );
  assert.equal(inspectLockStatus(deadLockPath), LOCK_STATUSES.CONFIRMED_ABANDONED);

  // 2. Alive PID + expired TTL -> EXPIRED_UNCERTAIN (never blindly deleted!)
  const uncertainLockPath = path.join(locksDir, "expired-alive.lock");
  fs.writeFileSync(
    uncertainLockPath,
    JSON.stringify({
      ownerId: "o-alive",
      transactionId: "tx-alive-exp",
      pid: process.pid,
      createdAt: new Date(Date.now() - 600_000).toISOString(),
      expiresAt: new Date(Date.now() - 5_000).toISOString(),
      projectRoot: projectDir,
      targets: ["src/b.css"],
    }),
  );
  assert.equal(inspectLockStatus(uncertainLockPath), LOCK_STATUSES.EXPIRED_UNCERTAIN);

  // 3. Alive PID + valid TTL -> ACTIVE
  const activeHandle = acquireLocks({
    projectDir,
    targets: ["src/z.css"],
    transactionId: "tx-active",
    ownerId: "o-active",
    ttlMs: 120_000,
  });
  assert.equal(inspectLockStatus(activeHandle.lockPaths[0]), LOCK_STATUSES.ACTIVE);

  // 4. EPERM simulation -> EXPIRED_UNCERTAIN
  const origKill = process.kill;
  t.after(() => {
    process.kill = origKill;
  });
  process.kill = (pid, sig) => {
    if (pid === 999991 && sig === 0) {
      const e = new Error("Operation not permitted");
      e.code = "EPERM";
      throw e;
    }
    return origKill.call(process, pid, sig);
  };
  const epermLockPath = path.join(locksDir, "eperm.lock");
  fs.writeFileSync(
    epermLockPath,
    JSON.stringify({
      ownerId: "o-eperm",
      transactionId: "tx-eperm",
      pid: 999991,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      projectRoot: projectDir,
      targets: ["src/a.css"],
    }),
  );
  assert.equal(inspectLockStatus(epermLockPath), LOCK_STATUSES.EXPIRED_UNCERTAIN);

  // Safe stale-lock cleanup deletes ONLY CONFIRMED_ABANDONED (while EPERM mock is still active)
  const cleanup = cleanupAbandonedLocks(projectDir);
  process.kill = origKill;
  assert.equal(cleanup.cleanedCount, 1);
  assert.equal(cleanup.cleaned[0].lockPath, deadLockPath);
  assert.equal(fs.existsSync(deadLockPath), false);
  assert.equal(fs.existsSync(uncertainLockPath), true);
  assert.equal(fs.existsSync(epermLockPath), true);
  assert.equal(fs.existsSync(activeHandle.lockPaths[0]), true);

  releaseLocks(activeHandle);
});

test("releaseLocks refuses to delete locks owned by another ownerId or transactionId", (t) => {
  const projectDir = makeTempProject(t);
  const realOwner = acquireLocks({
    projectDir,
    targets: ["src/a.css"],
    transactionId: "tx-real",
    ownerId: "owner-real",
  });
  const lockPath = realOwner.lockPaths[0];

  const wrongOwner = releaseLocks({
    ownerId: "owner-imposter",
    transactionId: "tx-real",
    locks: [{ target: "src/a.css", lockPath }],
  });
  assert.equal(wrongOwner.releasedCount, 0);
  assert.equal(wrongOwner.skipped[0].reason, "OWNER_OR_TRANSACTION_MISMATCH");
  assert.equal(fs.existsSync(lockPath), true);

  const wrongTx = releaseLocks({
    ownerId: "owner-real",
    transactionId: "tx-wrong",
    locks: [{ target: "src/a.css", lockPath }],
  });
  assert.equal(wrongTx.releasedCount, 0);
  assert.equal(fs.existsSync(lockPath), true);

  const right = releaseLocks(realOwner);
  assert.equal(right.releasedCount, 1);
  assert.equal(fs.existsSync(lockPath), false);
});
