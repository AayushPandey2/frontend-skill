import fs from "node:fs";
import path from "node:path";
import { blockedError } from "../core/errors.mjs";
import { ensureDir } from "../core/io.mjs";
import { projectWorkspaceDir } from "../core/paths.mjs";

const STALE_MS = 60_000;

export async function withWorkspaceLock(projectRoot, fn, { timeoutMs = 5000 } = {}) {
  const ws = projectWorkspaceDir(projectRoot);
  ensureDir(ws);
  const lockPath = path.join(ws, ".lock");
  const deadline = Date.now() + timeoutMs;

  while (true) {
    try {
      const fd = fs.openSync(lockPath, "wx");
      try {
        fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, acquiredAt: Date.now() }));
      } finally {
        fs.closeSync(fd);
      }
      break;
    } catch (err) {
      if (err.code !== "EEXIST") throw err;
      try {
        const meta = JSON.parse(fs.readFileSync(lockPath, "utf8"));
        if (Date.now() - Number(meta.acquiredAt || 0) > STALE_MS) {
          fs.rmSync(lockPath, { force: true });
          continue;
        }
      } catch {
        // Ignore unreadable lock payload until timeout
      }
      if (Date.now() >= deadline) {
        throw blockedError(`Concurrent workspace lock held at ${lockPath}`, { lockPath });
      }
      await new Promise((r) => setTimeout(r, 25));
    }
  }

  try {
    return await fn();
  } finally {
    fs.rmSync(lockPath, { force: true });
  }
}
