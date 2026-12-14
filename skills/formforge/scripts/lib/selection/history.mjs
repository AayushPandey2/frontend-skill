import fs from "node:fs";
import path from "node:path";
import { projectWorkspaceDir } from "../core/paths.mjs";
import { readJson } from "../core/io.mjs";

/**
 * Bounded diversity penalty from project history (max 0.25; never overrides strong task fit).
 */
export function loadRecentSelectionHistory(projectRoot) {
  if (!projectRoot) return new Set();
  const file = path.join(projectWorkspaceDir(projectRoot), "memory", "recent-selections.json");
  if (!fs.existsSync(file)) return new Set();
  try {
    const data = readJson(file);
    return new Set(Array.isArray(data.recentIds) ? data.recentIds : []);
  } catch {
    return new Set();
  }
}

export function historyPenaltyFor(itemId, recentSet) {
  return recentSet.has(itemId) ? 0.25 : 0;
}
