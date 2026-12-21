import path from "node:path";
import { randomBytes } from "node:crypto";
import { FormforgeError, redactSensitiveData, redactSensitiveText } from "./errors.mjs";
import { getRuntimePaths, resolveProjectRoot } from "./paths.mjs";
import { writeJsonAtomic } from "./io.mjs";

export const SCHEMA_VERSION = "1.1.0";

export const EXIT_CODES = Object.freeze({
  OK: 0,
  CHECK_FAILED: 1,
  BAD_ARGS: 2,
  BLOCKED: 3,
  INTERNAL_ERROR: 4,
});

export const OFFLOAD_THRESHOLDS = Object.freeze({
  verify: 6144,
  discover: 6144,
  default: 4096,
});

/**
 * Check whether a value is a non-null plain JSON object (not an array).
 * @param {unknown} value
 * @returns {boolean}
 */
function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Return the UTF-8 byte offload threshold for a command.
 * @param {string} command
 * @returns {number}
 */
export function getOffloadThreshold(command) {
  if (
    typeof command === "string" &&
    command !== "default" &&
    Object.prototype.hasOwnProperty.call(OFFLOAD_THRESHOLDS, command)
  ) {
    return OFFLOAD_THRESHOLDS[command];
  }
  return OFFLOAD_THRESHOLDS.default;
}

/**
 * Create a monotonic timer returning finite non-negative milliseconds.
 * @returns {{ elapsedMs: () => number }}
 */
export function createTimer() {
  const startNs = process.hrtime.bigint();
  return {
    elapsedMs() {
      const diffNs = process.hrtime.bigint() - startNs;
      const ms = Number(diffNs) / 1e6;
      return Number.isFinite(ms) && ms >= 0 ? Math.round(ms * 1000) / 1000 : 0;
    },
  };
}

/**
 * Build a non-empty inline summary for an offloaded payload.
 * Uses a custom projector if supplied and it returns a non-empty plain object;
 * otherwise returns a generic structural summary.
 * @param {string} command
 * @param {Record<string, unknown>} data
 * @param {((data: Record<string, unknown>, command: string) => Record<string, unknown>) | null} [projector]
 * @returns {Record<string, unknown>}
 */
export function summarizePayload(command, data, projector = null) {
  if (typeof projector === "function") {
    const projected = projector(data, command);
    if (isPlainObject(projected) && Object.keys(projected).length > 0) {
      return projected;
    }
  }

  const originalKeys = isPlainObject(data) ? Object.keys(data) : [];
  const arrayCounts = {};
  if (isPlainObject(data)) {
    for (const key of originalKeys) {
      if (Array.isArray(data[key])) {
        arrayCounts[key] = data[key].length;
      }
    }
  }

  const status =
    isPlainObject(data) && typeof data.status === "string"
      ? data.status
      : isPlainObject(data) && typeof data.decision === "string"
        ? data.decision
        : "offloaded";

  return {
    summary: true,
    command: typeof command === "string" && command.trim().length > 0 ? command : "unknown",
    originalKeys,
    keyCount: originalKeys.length,
    arrayCounts,
    status,
  };
}

/**
 * Build a collision-resistant artifact filename for an offloaded command payload.
 * Format: `<command>-<timestamp>-<randomId>.json`
 * @param {string} command
 * @returns {string}
 */
function createArtifactFilename(command) {
  const safeCommand = String(command)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "") || "command";
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const randomId = randomBytes(6).toString("hex");
  return `${safeCommand}-${timestamp}-${randomId}.json`;
}

/**
 * Build a validated Envelope v1.1.0, automatically offloading large payloads
 * above the command's UTF-8 byte threshold into `<project>/.formforge/artifacts/`.
 * @param {{
 *   command: string,
 *   ok: boolean,
 *   exitCode: number,
 *   durationMs: number,
 *   data?: Record<string, unknown>,
 *   warnings?: unknown[],
 *   projectDir?: string | null,
 *   summaryProjector?: ((data: Record<string, unknown>, command: string) => Record<string, unknown>) | null,
 *   allowSkillMutation?: boolean,
 * }} params
 * @returns {Promise<{
 *   schemaVersion: string,
 *   command: string,
 *   ok: boolean,
 *   exitCode: number,
 *   durationMs: number,
 *   offloaded: boolean,
 *   artifactPath: string | null,
 *   warnings: unknown[],
 *   data: Record<string, unknown>,
 * }>}
 */
export async function buildEnvelope({
  command,
  ok,
  exitCode,
  durationMs,
  data = {},
  warnings = [],
  projectDir = null,
  summaryProjector = null,
  allowSkillMutation = false,
} = {}) {
  if (typeof command !== "string" || command.trim().length === 0) {
    throw new FormforgeError(
      "Envelope command must be a non-empty string",
      "INVALID_ENVELOPE_INPUT",
      EXIT_CODES.INTERNAL_ERROR,
      { field: "command", received: command },
    );
  }
  if (typeof ok !== "boolean") {
    throw new FormforgeError(
      "Envelope ok must be a boolean",
      "INVALID_ENVELOPE_INPUT",
      EXIT_CODES.INTERNAL_ERROR,
      { field: "ok", received: ok },
    );
  }
  if (!Number.isInteger(exitCode) || exitCode < 0 || exitCode > 4) {
    throw new FormforgeError(
      "Envelope exitCode must be an integer between 0 and 4",
      "INVALID_ENVELOPE_INPUT",
      EXIT_CODES.INTERNAL_ERROR,
      { field: "exitCode", received: exitCode },
    );
  }
  if (ok === true && exitCode !== 0) {
    throw new FormforgeError(
      `Envelope invariant violated: ok=true requires exitCode=0 (received ${exitCode})`,
      "INVALID_ENVELOPE_INPUT",
      EXIT_CODES.INTERNAL_ERROR,
      { ok, exitCode },
    );
  }
  if (ok === false && exitCode === 0) {
    throw new FormforgeError(
      "Envelope invariant violated: ok=false requires non-zero exitCode",
      "INVALID_ENVELOPE_INPUT",
      EXIT_CODES.INTERNAL_ERROR,
      { ok, exitCode },
    );
  }
  if (typeof durationMs !== "number" || !Number.isFinite(durationMs) || durationMs < 0) {
    throw new FormforgeError(
      "Envelope durationMs must be a finite non-negative number",
      "INVALID_ENVELOPE_INPUT",
      EXIT_CODES.INTERNAL_ERROR,
      { field: "durationMs", received: durationMs },
    );
  }
  if (!Array.isArray(warnings) || !warnings.every((w) => typeof w === "string")) {
    throw new FormforgeError(
      "Envelope warnings must be an array of strings",
      "INVALID_ENVELOPE_INPUT",
      EXIT_CODES.INTERNAL_ERROR,
      { field: "warnings", received: warnings },
    );
  }
  if (!isPlainObject(data)) {
    throw new FormforgeError(
      "Envelope data must be a plain object",
      "INVALID_ENVELOPE_INPUT",
      EXIT_CODES.INTERNAL_ERROR,
      { field: "data" },
    );
  }

  let serialized;
  try {
    serialized = JSON.stringify(data);
  } catch (err) {
    const cause = err instanceof Error ? err.message : String(err);
    throw new FormforgeError(
      `Envelope data is not JSON-serializable: ${cause}`,
      "INVALID_ENVELOPE_INPUT",
      EXIT_CODES.INTERNAL_ERROR,
      { field: "data", cause },
    );
  }
  if (typeof serialized !== "string") {
    throw new FormforgeError(
      "Envelope data is not JSON-serializable",
      "INVALID_ENVELOPE_INPUT",
      EXIT_CODES.INTERNAL_ERROR,
      { field: "data" },
    );
  }

  const byteLength = Buffer.byteLength(serialized, "utf8");
  const threshold = getOffloadThreshold(command);

  let offloaded = false;
  let artifactPath = null;
  let finalData = data;

  if (byteLength > threshold) {
    const resolvedProjectDir = resolveProjectRoot(projectDir ?? process.cwd());
    const runtimePaths = getRuntimePaths(resolvedProjectDir);
    const filename = createArtifactFilename(command);
    const targetPath = path.join(runtimePaths.artifacts, filename);

    // Propagates any write error directly so we never claim offloaded: true on failure.
    const written = writeJsonAtomic(targetPath, data, {
      projectDir: resolvedProjectDir,
      allowSkillMutation,
    });

    offloaded = true;
    artifactPath = written.path;
    finalData = summarizePayload(command, data, summaryProjector);
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    command,
    ok,
    exitCode,
    durationMs,
    offloaded,
    artifactPath,
    warnings: [...warnings],
    data: finalData,
  };
}

/**
 * Synchronous helper producing a valid error Envelope v1.1.0.
 * @param {{
 *   command?: string,
 *   code?: string,
 *   message?: string,
 *   exitCode?: number,
 *   durationMs?: number,
 *   details?: Record<string, unknown>,
 *   warnings?: unknown[],
 * }} params
 */
export function buildErrorEnvelope({
  command = "unknown",
  code = "INTERNAL_ERROR",
  message = "An internal error occurred",
  exitCode = EXIT_CODES.INTERNAL_ERROR,
  durationMs = 0,
  details = {},
  warnings = [],
} = {}) {
  const normalizedCommand =
    typeof command === "string" && command.trim().length > 0 ? command : "unknown";
  const normalizedExitCode =
    Number.isInteger(exitCode) && exitCode >= 1 && exitCode <= 4
      ? exitCode
      : EXIT_CODES.INTERNAL_ERROR;
  const normalizedDurationMs =
    typeof durationMs === "number" && Number.isFinite(durationMs) && durationMs >= 0
      ? durationMs
      : 0;
  const normalizedDetails = isPlainObject(details) ? redactSensitiveData(details) : {};
  const normalizedWarnings = Array.isArray(warnings)
    ? warnings.map((w) => redactSensitiveText(typeof w === "string" ? w : String(w)))
    : [];

  return {
    schemaVersion: SCHEMA_VERSION,
    command: normalizedCommand,
    ok: false,
    exitCode: normalizedExitCode,
    durationMs: normalizedDurationMs,
    offloaded: false,
    artifactPath: null,
    warnings: normalizedWarnings,
    data: {
      error: {
        code: typeof code === "string" && code.trim().length > 0 ? code : "INTERNAL_ERROR",
        message: typeof message === "string" && message.trim().length > 0 ? redactSensitiveText(message) : "An internal error occurred",
        details: normalizedDetails,
      },
    },
  };
}
