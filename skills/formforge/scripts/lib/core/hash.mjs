import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { badArgs } from "./errors.mjs";

/**
 * Deterministic canonical JSON serialization (keys sorted recursively).
 * @param {unknown} value
 * @returns {string}
 */
export function canonicalJson(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map((item) => canonicalJson(item === undefined ? null : item)).join(",") + "]";
  }
  const keys = Object.keys(value)
    .filter((k) => value[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(value[k])).join(",") + "}";
}

/**
 * Compute SHA-256 hex digest of a string, Buffer, or canonicalized object.
 * @param {unknown} input
 * @returns {string}
 */
export function sha256(input) {
  const h = createHash("sha256");
  if (Buffer.isBuffer(input) || typeof input === "string") {
    h.update(input);
  } else {
    h.update(canonicalJson(input));
  }
  return h.digest("hex");
}

/**
 * Compute a deterministic SHA-256 digest of all regular files in a directory.
 * Rejects symlinks to prevent evidence substitution.
 * @param {string} dir
 * @param {{ ignore?: (rel: string) => boolean }} [opts]
 * @returns {string}
 */
export function digestDirectory(dir, opts = {}) {
  const abs = path.resolve(dir);
  if (!fs.existsSync(abs)) {
    throw badArgs(`Cannot digest missing directory: ${abs}`);
  }
  const entries = [];
  function walk(cur) {
    const items = fs.readdirSync(cur).sort();
    for (const name of items) {
      const full = path.join(cur, name);
      const rel = path.relative(abs, full).split(path.sep).join("/");
      if (opts.ignore && opts.ignore(rel)) continue;
      const lst = fs.lstatSync(full);
      if (lst.isSymbolicLink()) {
        throw badArgs(`Symlinks are prohibited in hashed evidence/source directories: ${rel}`);
      }
      if (lst.isDirectory()) {
        walk(full);
      } else if (lst.isFile()) {
        entries.push([rel, sha256(fs.readFileSync(full))]);
      }
    }
  }
  walk(abs);
  return sha256(entries);
}
