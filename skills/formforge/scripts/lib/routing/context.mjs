import fs from "node:fs";
import path from "node:path";
import { SKILL_ROOT, resolveInside } from "../core/paths.mjs";

/**
 * Measure exact file count, byte size, and transparent token estimate (~4 bytes/token)
 * for progressive-disclosure references loaded by a route.
 * @param {string[]} refs
 * @param {number} budgetTokens
 */
export function measureContextLoad(refs, budgetTokens) {
  const uniqueRefs = [...new Set(refs)].sort();
  const files = [];
  let totalBytes = 0;

  for (const rel of uniqueRefs) {
    const abs = resolveInside(SKILL_ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    const bytes = fs.statSync(abs).size;
    totalBytes += bytes;
    files.push({ path: rel, bytes, estimatedTokens: Math.ceil(bytes / 4) });
  }

  const estimatedTokens = Math.ceil(totalBytes / 4);
  return {
    fileCount: files.length,
    totalBytes,
    estimatedTokens,
    budgetTokens,
    withinBudget: estimatedTokens <= budgetTokens,
    files,
  };
}
