/**
 * Project-local token generation history and advisory hue-collision detection
 * for Formforge v6.0.0-alpha.3.
 *
 * Stores bounded history at `<project>/.formforge/history.json` via atomic writes
 * and `assertWritableProjectPath`. Hue collision warnings are advisory only and
 * suppressed when `preserveBrand: true`.
 *
 * Zero third-party runtime dependencies; Node.js >=18.18.0 ESM only.
 */
import fs from "node:fs";
import path from "node:path";
import { badArgs } from "../core/errors.mjs";
import { readJson, writeJsonAtomic } from "../core/io.mjs";
import { assertWritableProjectPath, getRuntimePaths } from "../core/paths.mjs";

export const HUE_COLLISION_THRESHOLD_DEG = 15;
const HISTORY_SCHEMA_VERSION = "1.0.0";
const ACHROMATIC_EPSILON = 1e-6;

/**
 * Compute shortest circular angular distance in degrees [0, 180] between two hues.
 * Returns `null` when either hue is `null` or `undefined` (achromatic).
 *
 * Example: `circularHueDistance(359, 1) === 2`.
 *
 * @param {number | null | undefined} h1
 * @param {number | null | undefined} h2
 * @returns {number | null}
 */
export function circularHueDistance(h1, h2) {
  if (h1 === null || h1 === undefined || h2 === null || h2 === undefined) {
    return null;
  }
  if (typeof h1 !== "number" || !Number.isFinite(h1)) {
    throw badArgs(`Expected finite hue angle for h1 (received ${String(h1)})`, { field: "h1", received: h1 });
  }
  if (typeof h2 !== "number" || !Number.isFinite(h2)) {
    throw badArgs(`Expected finite hue angle for h2 (received ${String(h2)})`, { field: "h2", received: h2 });
  }

  const a = ((h1 % 360) + 360) % 360;
  const b = ((h2 % 360) + 360) % 360;
  const diff = Math.abs(a - b);
  return Math.min(diff, 360 - diff);
}

/**
 * Resolve `<project>/.formforge/history.json` path without creating directories.
 * @param {string} projectDir
 * @returns {string}
 */
function getHistoryPath(projectDir) {
  const runtimePaths = getRuntimePaths(projectDir);
  return path.join(runtimePaths.root, "history.json");
}

/**
 * Read project-local token history from `<project>/.formforge/history.json`.
 * Returns an empty history structure if the file does not yet exist.
 *
 * @param {string} projectDir
 * @returns {{ version: string, entries: Array<Record<string, unknown>> }}
 */
export function readTokenHistory(projectDir) {
  const historyPath = getHistoryPath(projectDir);
  if (!fs.existsSync(historyPath)) {
    return {
      version: HISTORY_SCHEMA_VERSION,
      entries: [],
    };
  }
  const parsed = readJson(historyPath);
  if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.entries)) {
    return {
      version: HISTORY_SCHEMA_VERSION,
      entries: [],
    };
  }
  return {
    version: typeof parsed.version === "string" ? parsed.version : HISTORY_SCHEMA_VERSION,
    entries: parsed.entries.filter((e) => e && typeof e === "object"),
  };
}

/**
 * Append a token generation entry to `<project>/.formforge/history.json` with
 * bounded retention (`maxEntries`, default 50) using atomic writes inside project root.
 *
 * @param {string} projectDir
 * @param {{
 *   seedHex: string,
 *   oklch: { L: number, C: number, H: number | null },
 *   timestamp?: string,
 *   theme?: string,
 *   preserveBrand?: boolean,
 *   name?: string | null,
 * }} entry
 * @param {{ maxEntries?: number }} [opts]
 * @returns {{
 *   path: string,
 *   entry: Record<string, unknown>,
 *   totalEntries: number,
 *   history: { version: string, entries: Array<Record<string, unknown>> },
 * }}
 */
export function recordTokenHistory(projectDir, entry, opts = {}) {
  if (!entry || typeof entry !== "object") {
    throw badArgs("History entry must be a plain object", { received: entry });
  }
  const maxEntries = opts?.maxEntries ?? 50;
  if (!Number.isInteger(maxEntries) || maxEntries < 1) {
    throw badArgs(`maxEntries must be a positive integer (received ${String(maxEntries)})`, {
      field: "maxEntries",
      received: maxEntries,
    });
  }

  const historyPath = getHistoryPath(projectDir);
  const canonicalPath = assertWritableProjectPath(projectDir, historyPath);
  const existing = readTokenHistory(projectDir);

  const normalizedEntry = {
    timestamp: typeof entry.timestamp === "string" ? entry.timestamp : new Date().toISOString(),
    seedHex: typeof entry.seedHex === "string" ? entry.seedHex : null,
    oklch:
      entry.oklch && typeof entry.oklch === "object"
        ? {
            L: entry.oklch.L,
            C: entry.oklch.C,
            H: entry.oklch.H ?? null,
          }
        : null,
    theme: typeof entry.theme === "string" ? entry.theme : "both",
    preserveBrand: Boolean(entry.preserveBrand),
    name: typeof entry.name === "string" ? entry.name : null,
  };

  const combined = [...existing.entries, normalizedEntry];
  const boundedEntries = combined.length > maxEntries ? combined.slice(combined.length - maxEntries) : combined;

  const updatedHistory = {
    version: HISTORY_SCHEMA_VERSION,
    entries: boundedEntries,
  };

  const written = writeJsonAtomic(canonicalPath, updatedHistory, { projectDir });

  return {
    path: written.path,
    entry: normalizedEntry,
    totalEntries: boundedEntries.length,
    history: updatedHistory,
  };
}

/**
 * Advisory hue-collision check comparing a new seed OKLCH color against historical seeds.
 * Suppressed when `preserveBrand: true` or when the seed is achromatic (`H === null` / `C < 1e-6`).
 *
 * @param {{ L?: number, C?: number, H: number | null }} seedOklch
 * @param {Array<Record<string, any>>} historyEntries
 * @param {{ preserveBrand?: boolean, thresholdDeg?: number }} [opts]
 * @returns {{
 *   collision: boolean,
 *   suppressed: boolean,
 *   advisoryOnly: true,
 *   reason: string,
 *   thresholdDeg: number,
 *   nearest: { seedHex: string | null, hue: number, distanceDeg: number, timestamp: string | null } | null,
 *   collisions: Array<{ seedHex: string | null, hue: number, distanceDeg: number, timestamp: string | null }>,
 *   advisory: string | null,
 * }}
 */
export function checkHueCollision(seedOklch, historyEntries, opts = {}) {
  const preserveBrand = Boolean(opts?.preserveBrand);
  const thresholdDeg = opts?.thresholdDeg ?? HUE_COLLISION_THRESHOLD_DEG;

  if (typeof thresholdDeg !== "number" || !Number.isFinite(thresholdDeg) || thresholdDeg <= 0 || thresholdDeg > 180) {
    throw badArgs(`thresholdDeg must be a finite number in (0, 180] (received ${String(thresholdDeg)})`, {
      field: "thresholdDeg",
      received: thresholdDeg,
    });
  }

  if (preserveBrand) {
    return {
      collision: false,
      suppressed: true,
      advisoryOnly: true,
      reason: "preserve-brand-enabled",
      thresholdDeg,
      nearest: null,
      collisions: [],
      advisory: null,
    };
  }

  if (
    !seedOklch ||
    typeof seedOklch !== "object" ||
    seedOklch.H === null ||
    seedOklch.H === undefined ||
    (typeof seedOklch.C === "number" && seedOklch.C < ACHROMATIC_EPSILON)
  ) {
    return {
      collision: false,
      suppressed: false,
      advisoryOnly: true,
      reason: "achromatic-seed",
      thresholdDeg,
      nearest: null,
      collisions: [],
      advisory: null,
    };
  }

  const entries = Array.isArray(historyEntries) ? historyEntries : [];
  const collisions = [];
  let nearest = null;

  for (const item of entries) {
    const itemHue = item?.oklch?.H ?? item?.H ?? null;
    const itemChroma = item?.oklch?.C ?? item?.C;
    if (itemHue === null || itemHue === undefined) continue;
    if (typeof itemChroma === "number" && itemChroma < ACHROMATIC_EPSILON) continue;

    const dist = circularHueDistance(seedOklch.H, itemHue);
    if (dist === null) continue;

    const match = {
      seedHex: typeof item?.seedHex === "string" ? item.seedHex : null,
      hue: itemHue,
      distanceDeg: Math.round(dist * 1000) / 1000,
      timestamp: typeof item?.timestamp === "string" ? item.timestamp : null,
    };

    if (nearest === null || dist < nearest.distanceDeg) {
      nearest = match;
    }
    if (dist < thresholdDeg) {
      collisions.push(match);
    }
  }

  const hasCollision = collisions.length > 0;
  return {
    collision: hasCollision,
    suppressed: false,
    advisoryOnly: true,
    reason: hasCollision ? "hue-within-collision-threshold" : "clear",
    thresholdDeg,
    nearest,
    collisions,
    advisory: hasCollision
      ? `Seed hue (${Math.round(seedOklch.H * 10) / 10}°) is within ${thresholdDeg}° of ${collisions.length} previous project seed(s) (nearest: ${nearest.seedHex || "unknown"} at ${nearest.distanceDeg}° distance). Consider rotating hue or pass --preserve-brand to suppress.`
      : null,
  };
}
