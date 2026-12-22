import fs from "node:fs";
import path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { FormforgeError, badArgs } from "./errors.mjs";
import { assertNotInSkillRoot, assertWritableProjectPath } from "./paths.mjs";

/**
 * Validate that a file path argument is a non-empty string.
 * @param {unknown} filePath
 */
function assertFilePathString(filePath) {
  if (typeof filePath !== "string" || filePath.trim().length === 0) {
    throw new FormforgeError(
      "File path must be a non-empty string",
      "BAD_ARGS",
      2,
      { filePath, cause: "Invalid file path input type" },
    );
  }
}

/**
 * Convert a filesystem read error into a structured FormforgeError.
 * @param {string} filePath
 * @param {NodeJS.ErrnoException} err
 * @returns {FormforgeError}
 */
function mapReadError(filePath, err) {
  const errCode = err && typeof err === "object" ? err.code : undefined;
  const cause = err instanceof Error ? err.message : String(err);

  if (errCode === "ENOENT") {
    return new FormforgeError(`File not found: ${filePath}`, "ENOENT", 4, {
      filePath,
      cause,
    });
  }
  if (errCode === "EACCES" || errCode === "EPERM") {
    return new FormforgeError(`Permission denied reading file: ${filePath}`, "EACCES", 4, {
      filePath,
      cause,
    });
  }
  return new FormforgeError(`Unable to read file ${filePath}: ${cause}`, "IO_READ_ERROR", 4, {
    filePath,
    cause,
  });
}

/**
 * Enforce destination boundary rules before any filesystem write.
 * @param {string} targetPath
 * @param {{ projectDir?: string | null, allowSkillMutation?: boolean }} [options]
 */
function enforceWriteBoundary(targetPath, options = {}) {
  const allowSkillMutation = Boolean(options && options.allowSkillMutation);
  if (options && options.projectDir !== undefined && options.projectDir !== null) {
    assertWritableProjectPath(options.projectDir, targetPath, { allowSkillMutation });
  } else {
    assertNotInSkillRoot(targetPath, { allowSkillMutation });
  }
}

/**
 * Compute lowercase 64-character SHA-256 hex digest of a Buffer, Uint8Array, or string.
 * @param {Buffer | Uint8Array | string} input
 * @returns {string}
 */
export function hashBufferSha256(input) {
  if (typeof input !== "string" && !Buffer.isBuffer(input) && !(input instanceof Uint8Array)) {
    throw new FormforgeError(
      "Hash input must be a Buffer, Uint8Array, or string",
      "BAD_ARGS",
      2,
      { receivedType: typeof input },
    );
  }
  return createHash("sha256").update(input).digest("hex");
}

/**
 * Compute lowercase 64-character SHA-256 hex digest of a file's contents.
 * Throws a structured FormforgeError on read failure.
 * @param {string} filePath
 * @returns {string}
 */
export function hashFileSha256(filePath) {
  assertFilePathString(filePath);
  let buf;
  try {
    buf = fs.readFileSync(filePath);
  } catch (err) {
    throw mapReadError(filePath, err);
  }
  return hashBufferSha256(buf);
}

/**
 * Compatibility export: Read a UTF-8 text file.
 * @param {string} filePath
 * @returns {string}
 */
export function readText(filePath) {
  assertFilePathString(filePath);
  try {
    return fs.readFileSync(filePath, "utf8");
  } catch (err) {
    throw badArgs(`Unable to read file ${filePath}: ${err.message}`);
  }
}

/**
 * Read a UTF-8 file and parse JSON with structured errors.
 * Never fabricates line or column numbers.
 * @param {string} filePath
 * @returns {unknown}
 */
export function readJson(filePath) {
  assertFilePathString(filePath);
  let raw;
  try {
    raw = fs.readFileSync(filePath, "utf8");
  } catch (err) {
    throw mapReadError(filePath, err);
  }
  try {
    return JSON.parse(raw);
  } catch (err) {
    const cause = err instanceof Error ? err.message : String(err);
    throw new FormforgeError(`Invalid JSON in ${filePath}: ${cause}`, "INVALID_JSON", 4, {
      filePath,
      cause,
    });
  }
}

/**
 * Internal atomic file writer using collision-resistant temp file, fsync, and atomic rename.
 * Preserves any existing destination file intact on error and cleans up the temp file.
 * @param {string} absPath
 * @param {Buffer} buffer
 * @returns {{ path: string, bytes: number, sha256: string }}
 */
function writeBufferAtomicInternal(absPath, buffer) {
  const dir = path.dirname(absPath);
  const base = path.basename(absPath);
  let tmpPath = null;
  let fd = null;

  try {
    fs.mkdirSync(dir, { recursive: true });
    tmpPath = path.join(dir, `.${base}.${process.pid}.${randomBytes(8).toString("hex")}.tmp`);
    fd = fs.openSync(tmpPath, "wx", 0o644);
    fs.writeFileSync(fd, buffer);
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;
    fs.renameSync(tmpPath, absPath);
    tmpPath = null;
    return {
      path: absPath,
      bytes: buffer.byteLength,
      sha256: hashBufferSha256(buffer),
    };
  } catch (err) {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // Ignore cleanup close errors
      }
    }
    if (tmpPath !== null) {
      try {
        if (fs.existsSync(tmpPath)) {
          fs.unlinkSync(tmpPath);
        }
      } catch {
        // Ignore cleanup unlink errors
      }
    }
    if (err instanceof FormforgeError) {
      throw err;
    }
    const errCode = err && typeof err === "object" ? err.code : undefined;
    const cause = err instanceof Error ? err.message : String(err);
    const code = errCode === "EACCES" || errCode === "EPERM" ? "EACCES" : "IO_WRITE_ERROR";
    throw new FormforgeError(`Failed to write file ${absPath}: ${cause}`, code, 4, {
      filePath: absPath,
      cause,
    });
  }
}

/**
 * Atomically write JSON data to a destination file with boundary validation,
 * pre-write serialization, collision-resistant temp file, fsync, and atomic rename.
 * @param {string} filePath
 * @param {unknown} data
 * @param {{ projectDir?: string | null, allowSkillMutation?: boolean, spaces?: number }} [options]
 * @returns {{ path: string, bytes: number, sha256: string }}
 */
export function writeJsonAtomic(filePath, data, options = {}) {
  assertFilePathString(filePath);
  const abs = path.resolve(filePath);
  enforceWriteBoundary(abs, options);

  const spaces = options && options.spaces !== undefined ? options.spaces : 2;
  let serialized;
  try {
    serialized = JSON.stringify(data, null, spaces);
  } catch (err) {
    const cause = err instanceof Error ? err.message : String(err);
    throw new FormforgeError(`Unable to serialize JSON for ${abs}: ${cause}`, "INVALID_JSON", 4, {
      filePath: abs,
      cause,
    });
  }
  if (typeof serialized !== "string") {
    throw new FormforgeError(`Data is not JSON-serializable for ${abs}`, "INVALID_JSON", 4, {
      filePath: abs,
      cause: "JSON.stringify returned undefined",
    });
  }

  const buffer = Buffer.from(`${serialized}\n`, "utf8");
  return writeBufferAtomicInternal(abs, buffer);
}

/**
 * Compatibility export: Atomically write text, Buffer, or JSON-serializable content.
 * @param {string} filePath
 * @param {string | Buffer | unknown} content
 * @param {{ projectDir?: string | null, allowSkillMutation?: boolean }} [options]
 * @returns {{ path: string, bytes: number, sha256: string }}
 */
export function writeAtomic(filePath, content, options = {}) {
  assertFilePathString(filePath);
  const abs = path.resolve(filePath);
  enforceWriteBoundary(abs, options);

  let buffer;
  if (Buffer.isBuffer(content)) {
    buffer = content;
  } else if (typeof content === "string") {
    buffer = Buffer.from(content, "utf8");
  } else {
    let serialized;
    try {
      serialized = JSON.stringify(content, null, 2);
    } catch (err) {
      const cause = err instanceof Error ? err.message : String(err);
      throw new FormforgeError(`Unable to serialize content for ${abs}: ${cause}`, "INVALID_JSON", 4, {
        filePath: abs,
        cause,
      });
    }
    if (typeof serialized !== "string") {
      throw new FormforgeError(`Content is not JSON-serializable for ${abs}`, "INVALID_JSON", 4, {
        filePath: abs,
        cause: "JSON.stringify returned undefined",
      });
    }
    buffer = Buffer.from(`${serialized}\n`, "utf8");
  }

  return writeBufferAtomicInternal(abs, buffer);
}

/**
 * Compatibility export: Append a JSONL record to a file.
 * @param {string} filePath
 * @param {unknown} record
 * @param {{ projectDir?: string | null, allowSkillMutation?: boolean }} [options]
 */
export function appendJsonl(filePath, record, options = {}) {
  assertFilePathString(filePath);
  const abs = path.resolve(filePath);
  enforceWriteBoundary(abs, options);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.appendFileSync(abs, `${JSON.stringify(record)}\n`, "utf8");
}

/**
 * Compatibility export: Ensure a directory exists recursively.
 * @param {string} dirPath
 * @param {{ projectDir?: string | null, allowSkillMutation?: boolean }} [options]
 * @returns {string}
 */
export function ensureDir(dirPath, options = {}) {
  assertFilePathString(dirPath);
  const abs = path.resolve(dirPath);
  enforceWriteBoundary(abs, options);
  fs.mkdirSync(abs, { recursive: true });
  return dirPath;
}
