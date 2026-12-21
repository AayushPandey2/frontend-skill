/**
 * Exclusive target lock management for Formforge v6.0.0-alpha.6 handoff transactions.
 *
 * - Zero third-party dependencies (Node.js >=18.18.0 ESM built-ins + lib/core/* only).
 * - Deterministic lexicographic lock ordering to prevent deadlocks.
 * - Kernel-level O_EXCL ("wx") exclusive lock file creation under <project>/.formforge/locks/.
 * - Honest PID + TTL lock inspection (never blindly deletes ACTIVE or EXPIRED_UNCERTAIN locks).
 */
import fs from "node:fs";
import path from "node:path";
import { EXIT_CODES, FormforgeError, badArgs } from "../core/errors.mjs";
import { hashBufferSha256 } from "../core/io.mjs";
import {
  assertWritableProjectPath,
  getRuntimePaths,
  resolveProjectRoot,
  safeSlug,
} from "../core/paths.mjs";

export const DEFAULT_LOCK_TTL_MS = 300_000;

export const LOCK_STATUSES = Object.freeze({
  ACTIVE: "ACTIVE",
  CONFIRMED_ABANDONED: "CONFIRMED_ABANDONED",
  EXPIRED_UNCERTAIN: "EXPIRED_UNCERTAIN",
  MISSING: "MISSING",
});

/**
 * Normalize a project-contained path into a POSIX relative path.
 * @param {string} projectRoot
 * @param {string} targetPath
 * @returns {{ canonicalPath: string, relativePath: string }}
 */
function resolveLockTarget(projectRoot, targetPath) {
  if (typeof targetPath !== "string" || targetPath.trim().length === 0) {
    throw badArgs("Lock target path must be a non-empty string", { targetPath });
  }
  const candidate = path.isAbsolute(targetPath)
    ? targetPath
    : path.resolve(projectRoot, targetPath);
  const canonicalPath = assertWritableProjectPath(projectRoot, candidate);
  const relativePath = path.relative(projectRoot, canonicalPath).split(path.sep).join("/");
  if (!relativePath || relativePath === ".") {
    throw badArgs("Lock target cannot be the project root directory itself", { targetPath });
  }
  return { canonicalPath, relativePath };
}

/**
 * Compute deterministic lock file path under <project>/.formforge/locks/ for a target relative path.
 * @param {string} projectDir
 * @param {string} targetRelPath
 * @returns {string}
 */
export function getLockFilePath(projectDir, targetRelPath) {
  const projectRoot = resolveProjectRoot(projectDir);
  const { relativePath } = resolveLockTarget(projectRoot, targetRelPath);
  const runtimePaths = getRuntimePaths(projectRoot);
  const digest = hashBufferSha256(relativePath).slice(0, 16);
  const slug = safeSlug(relativePath.replace(/\//g, "_"), "target").slice(0, 40);
  return path.join(runtimePaths.locks, `target-${digest}-${slug}.lock`);
}

/**
 * Read and parse lock metadata without deleting anything.
 * @param {string} lockPath
 * @returns {{ exists: boolean, parseValid: boolean, data: Record<string, any> | null, error: string | null }}
 */
function readLockPayload(lockPath) {
  let raw;
  try {
    raw = fs.readFileSync(lockPath, "utf8");
  } catch (err) {
    if (err && err.code === "ENOENT") {
      return { exists: false, parseValid: false, data: null, error: "ENOENT" };
    }
    return {
      exists: true,
      parseValid: false,
      data: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }

  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { exists: true, parseValid: false, data: null, error: "Lock payload is not an object" };
    }
    return { exists: true, parseValid: true, data: parsed, error: null };
  } catch (err) {
    return {
      exists: true,
      parseValid: false,
      data: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Inspect lock status using process.kill(pid, 0) and TTL timestamps.
 *
 * - Missing file -> "MISSING"
 * - ESRCH (dead PID on local host) -> "CONFIRMED_ABANDONED"
 * - EPERM (unowned process), invalid metadata, or alive + expired TTL -> "EXPIRED_UNCERTAIN"
 * - Alive PID + valid TTL -> "ACTIVE"
 *
 * Never modifies or deletes lock files.
 *
 * @param {string} lockPath
 * @returns {"ACTIVE" | "CONFIRMED_ABANDONED" | "EXPIRED_UNCERTAIN" | "MISSING"}
 */
export function inspectLockStatus(lockPath) {
  if (typeof lockPath !== "string" || lockPath.trim().length === 0) {
    throw badArgs("lockPath must be a non-empty string", { lockPath });
  }

  const read = readLockPayload(lockPath);
  if (!read.exists) {
    return LOCK_STATUSES.MISSING;
  }
  if (!read.parseValid || !read.data) {
    return LOCK_STATUSES.EXPIRED_UNCERTAIN;
  }

  const pid = read.data.pid;
  if (typeof pid !== "number" || !Number.isInteger(pid) || pid <= 0) {
    return LOCK_STATUSES.EXPIRED_UNCERTAIN;
  }

  let processAlive = false;
  try {
    process.kill(pid, 0);
    processAlive = true;
  } catch (err) {
    const code = err && typeof err === "object" ? err.code : undefined;
    if (code === "ESRCH") {
      return LOCK_STATUSES.CONFIRMED_ABANDONED;
    }
    // EPERM or any unexpected error leaves ownership/liveness uncertain
    return LOCK_STATUSES.EXPIRED_UNCERTAIN;
  }

  if (processAlive) {
    const expiresAtMs = Date.parse(read.data.expiresAt);
    if (!Number.isFinite(expiresAtMs) || Date.now() > expiresAtMs) {
      return LOCK_STATUSES.EXPIRED_UNCERTAIN;
    }
    return LOCK_STATUSES.ACTIVE;
  }

  return LOCK_STATUSES.EXPIRED_UNCERTAIN;
}

/**
 * Inspect detailed lock status and parsed metadata for a lock file.
 * @param {string} lockPath
 */
export function inspectLockDetails(lockPath) {
  const status = inspectLockStatus(lockPath);
  const read = readLockPayload(lockPath);
  return {
    lockPath,
    status,
    exists: read.exists,
    parseValid: read.parseValid,
    metadata: read.data,
    error: read.error,
  };
}

/**
 * Acquire exclusive O_EXCL locks for all target files in deterministic sorted order.
 * Rolls back any locks acquired in this call if contention or error occurs.
 *
 * @param {{
 *   projectDir: string,
 *   targets: string[],
 *   transactionId: string,
 *   ownerId: string,
 *   ttlMs?: number,
 * }} options
 */
export function acquireLocks({
  projectDir,
  targets,
  transactionId,
  ownerId,
  ttlMs = DEFAULT_LOCK_TTL_MS,
} = {}) {
  if (!Array.isArray(targets) || targets.length === 0) {
    throw badArgs("acquireLocks requires a non-empty targets array", { targets });
  }
  if (typeof transactionId !== "string" || transactionId.trim().length === 0) {
    throw badArgs("acquireLocks requires a non-empty transactionId", { transactionId });
  }
  if (typeof ownerId !== "string" || ownerId.trim().length === 0) {
    throw badArgs("acquireLocks requires a non-empty ownerId", { ownerId });
  }
  if (typeof ttlMs !== "number" || !Number.isFinite(ttlMs) || ttlMs <= 0) {
    throw badArgs("acquireLocks ttlMs must be a positive finite number", { ttlMs });
  }

  const projectRoot = resolveProjectRoot(projectDir);
  const runtimePaths = getRuntimePaths(projectRoot);

  // Resolve and deterministically sort target relative paths before acquiring any locks
  const resolvedMap = new Map();
  for (const rawTarget of targets) {
    const resolved = resolveLockTarget(projectRoot, rawTarget);
    if (!resolvedMap.has(resolved.relativePath)) {
      resolvedMap.set(resolved.relativePath, resolved);
    }
  }

  const sortedTargets = [...resolvedMap.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  fs.mkdirSync(runtimePaths.locks, { recursive: true });

  const nowMs = Date.now();
  const createdAt = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + ttlMs).toISOString();

  const acquired = [];

  const rollbackAcquired = () => {
    for (let i = acquired.length - 1; i >= 0; i -= 1) {
      const item = acquired[i];
      try {
        const current = readLockPayload(item.lockPath);
        if (
          current.exists &&
          current.parseValid &&
          current.data?.ownerId === ownerId &&
          current.data?.transactionId === transactionId
        ) {
          fs.unlinkSync(item.lockPath);
        }
      } catch {
        // Best-effort cleanup of our own partially acquired locks
      }
    }
  };

  for (const relPath of sortedTargets) {
    const lockPath = getLockFilePath(projectRoot, relPath);
    const payload = {
      ownerId,
      transactionId,
      pid: process.pid,
      createdAt,
      expiresAt,
      projectRoot,
      target: relPath,
      targets: sortedTargets,
    };

    let fd = null;
    try {
      fd = fs.openSync(lockPath, "wx", 0o600);
      fs.writeFileSync(fd, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
      fs.fsyncSync(fd);
      fs.closeSync(fd);
      fd = null;
      acquired.push({
        target: relPath,
        canonicalPath: resolvedMap.get(relPath).canonicalPath,
        lockPath,
      });
    } catch (err) {
      if (fd !== null) {
        try {
          fs.closeSync(fd);
        } catch {
          // Ignore close error
        }
        try {
          fs.unlinkSync(lockPath);
        } catch {
          // Ignore unlink error
        }
      }
      rollbackAcquired();

      const errCode = err && typeof err === "object" ? err.code : undefined;
      if (errCode === "EEXIST") {
        const existingStatus = inspectLockStatus(lockPath);
        const existing = readLockPayload(lockPath);
        throw new FormforgeError(
          `Lock contention on target "${relPath}" (status: ${existingStatus})`,
          "LOCK_CONTENTION",
          EXIT_CODES.BLOCKED,
          {
            target: relPath,
            lockPath,
            existingStatus,
            existingOwnerId: existing.data?.ownerId ?? null,
            existingTransactionId: existing.data?.transactionId ?? null,
            existingPid: existing.data?.pid ?? null,
            requestedTransactionId: transactionId,
            requestedOwnerId: ownerId,
          },
        );
      }

      throw new FormforgeError(
        `Failed to acquire lock for "${relPath}": ${err instanceof Error ? err.message : String(err)}`,
        "LOCK_IO_ERROR",
        EXIT_CODES.INTERNAL_ERROR,
        { target: relPath, lockPath, code: errCode ?? null },
      );
    }
  }

  return {
    projectRoot,
    ownerId,
    transactionId,
    pid: process.pid,
    createdAt,
    expiresAt,
    targets: sortedTargets,
    locks: acquired,
    lockPaths: acquired.map((item) => item.lockPath),
  };
}

/**
 * Release only lock files from lockHandle that are still owned by matching { ownerId, transactionId }.
 * Never removes locks owned by a different owner or transaction.
 *
 * @param {{ ownerId?: string, transactionId?: string, locks?: Array<{ target?: string, lockPath: string }>, lockPaths?: string[] } | null | undefined} lockHandle
 */
export function releaseLocks(lockHandle) {
  if (!lockHandle || typeof lockHandle !== "object") {
    return { ok: true, released: [], skipped: [], releasedCount: 0 };
  }

  const ownerId = lockHandle.ownerId;
  const transactionId = lockHandle.transactionId;
  const entries = Array.isArray(lockHandle.locks)
    ? lockHandle.locks
    : Array.isArray(lockHandle.lockPaths)
      ? lockHandle.lockPaths.map((lockPath) => ({ lockPath, target: null }))
      : [];

  const released = [];
  const skipped = [];

  for (const entry of entries) {
    const lockPath = entry?.lockPath;
    if (typeof lockPath !== "string" || lockPath.length === 0) continue;

    const current = readLockPayload(lockPath);
    if (!current.exists) {
      skipped.push({ lockPath, target: entry.target ?? null, reason: "MISSING" });
      continue;
    }
    if (!current.parseValid || !current.data) {
      skipped.push({ lockPath, target: entry.target ?? null, reason: "INVALID_LOCK_PAYLOAD" });
      continue;
    }
    if (current.data.ownerId !== ownerId || current.data.transactionId !== transactionId) {
      skipped.push({
        lockPath,
        target: entry.target ?? null,
        reason: "OWNER_OR_TRANSACTION_MISMATCH",
        actualOwnerId: current.data.ownerId ?? null,
        actualTransactionId: current.data.transactionId ?? null,
      });
      continue;
    }

    try {
      fs.unlinkSync(lockPath);
      released.push({ lockPath, target: entry.target ?? current.data.target ?? null });
    } catch (err) {
      if (err && err.code === "ENOENT") {
        skipped.push({ lockPath, target: entry.target ?? null, reason: "MISSING" });
      } else {
        skipped.push({
          lockPath,
          target: entry.target ?? null,
          reason: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  return {
    ok: true,
    released,
    skipped,
    releasedCount: released.length,
  };
}

/**
 * Safely clean up ONLY CONFIRMED_ABANDONED locks in <project>/.formforge/locks/.
 * Refuses to delete ACTIVE or EXPIRED_UNCERTAIN locks.
 *
 * @param {string} projectDir
 */
export function cleanupAbandonedLocks(projectDir) {
  const projectRoot = resolveProjectRoot(projectDir);
  const runtimePaths = getRuntimePaths(projectRoot);

  if (!fs.existsSync(runtimePaths.locks)) {
    return {
      projectRoot,
      cleaned: [],
      preserved: [],
      cleanedCount: 0,
      activeCount: 0,
      uncertainCount: 0,
    };
  }

  const entries = fs.readdirSync(runtimePaths.locks, { withFileTypes: true });
  const cleaned = [];
  const preserved = [];
  let activeCount = 0;
  let uncertainCount = 0;

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".lock")) continue;
    const lockPath = path.join(runtimePaths.locks, entry.name);
    const status = inspectLockStatus(lockPath);

    if (status === LOCK_STATUSES.CONFIRMED_ABANDONED) {
      try {
        fs.unlinkSync(lockPath);
        cleaned.push({ lockPath, status });
      } catch (err) {
        if (!err || err.code !== "ENOENT") {
          preserved.push({
            lockPath,
            status,
            reason: err instanceof Error ? err.message : String(err),
          });
        }
      }
    } else if (status === LOCK_STATUSES.ACTIVE) {
      activeCount += 1;
      preserved.push({ lockPath, status, reason: "Lock is ACTIVE" });
    } else if (status === LOCK_STATUSES.EXPIRED_UNCERTAIN) {
      uncertainCount += 1;
      preserved.push({
        lockPath,
        status,
        reason: "Lock is EXPIRED_UNCERTAIN and will not be blindly deleted",
      });
    }
  }

  return {
    projectRoot,
    cleaned,
    preserved,
    cleanedCount: cleaned.length,
    activeCount,
    uncertainCount,
  };
}

export const cleanupStaleLocks = cleanupAbandonedLocks;
