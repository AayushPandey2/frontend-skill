import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FormforgeError, badArgs } from "./errors.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Canonical installed skill root, resolved strictly from module location (never CWD).
 * Uses fileURLToPath(import.meta.url) for Node.js >=18.18.0 compatibility.
 */
export const SKILL_ROOT = path.resolve(__dirname, "../../..");
export const ASSETS_ROOT = path.join(SKILL_ROOT, "assets");
export const POLICY_ROOT = path.join(ASSETS_ROOT, "policy");
export const SCHEMAS_ROOT = path.join(ASSETS_ROOT, "schemas");
export const CATALOG_ROOT = path.join(ASSETS_ROOT, "catalog");
export const REFERENCES_ROOT = path.join(SKILL_ROOT, "references");

const MAX_SYMLINK_DEPTH = 40;

/**
 * Return the canonical installed skill root.
 * @returns {string}
 */
export function getSkillRoot() {
  return SKILL_ROOT;
}

/**
 * Internal recursive canonicalizer that resolves symlinks along the deepest
 * existing ancestor (including dangling symlinks) and appends remaining segments.
 * @param {string} absPath
 * @param {number} depth
 * @returns {string}
 */
function canonicalizeInternal(absPath, depth) {
  if (depth > MAX_SYMLINK_DEPTH) {
    throw badArgs(`Too many symbolic links while resolving path: ${absPath}`, { path: absPath });
  }

  const trailing = [];
  let current = absPath;

  while (true) {
    let stat;
    try {
      stat = fs.lstatSync(current);
    } catch (err) {
      if (err && (err.code === "ENOENT" || err.code === "ENOTDIR")) {
        const parent = path.dirname(current);
        if (parent === current) {
          return trailing.length > 0 ? path.resolve(current, ...trailing.reverse()) : current;
        }
        trailing.push(path.basename(current));
        current = parent;
        continue;
      }
      throw err;
    }

    try {
      const real = fs.realpathSync(current);
      return trailing.length > 0 ? path.join(real, ...trailing.reverse()) : real;
    } catch (err) {
      // Handle dangling symlink by resolving its link target relative to its parent.
      if (stat.isSymbolicLink() && err && err.code === "ENOENT") {
        const linkTarget = fs.readlinkSync(current);
        const resolvedLink = path.resolve(path.dirname(current), linkTarget);
        const combined = trailing.length > 0
          ? path.join(resolvedLink, ...trailing.reverse())
          : resolvedLink;
        return canonicalizeInternal(combined, depth + 1);
      }
      if (err && err.code === "ELOOP") {
        throw badArgs(`Symbolic link loop detected while resolving path: ${absPath}`, {
          path: absPath,
          code: "ELOOP",
        });
      }
      throw err;
    }
  }
}

/**
 * Canonicalize a target path by resolving symlinks along its deepest existing
 * ancestor and appending any remaining non-existent segments.
 * Does not create any files or directories.
 * @param {string} targetPath
 * @returns {string}
 */
export function canonicalizeTargetPath(targetPath) {
  if (typeof targetPath !== "string" || targetPath.trim().length === 0) {
    throw badArgs("Target path must be a non-empty string", { received: targetPath });
  }
  return canonicalizeInternal(path.resolve(targetPath), 0);
}

/**
 * Resolve and canonicalize a project root directory (defaults to process.cwd()).
 * @param {string} [projectDir]
 * @returns {string}
 */
export function resolveProjectRoot(projectDir = process.cwd()) {
  const dir = projectDir === undefined || projectDir === null ? process.cwd() : projectDir;
  if (typeof dir !== "string" || dir.trim().length === 0) {
    throw badArgs("Project directory must be a non-empty string", { received: projectDir });
  }
  return canonicalizeTargetPath(dir);
}

/**
 * Return standard Formforge runtime paths under `<project>/.formforge/`
 * without creating any directories.
 * @param {string} [projectDir]
 * @returns {{ root: string, artifacts: string, locks: string, checkpoints: string, evidence: string, cache: string, discoveryCache: string }}
 */
export function getRuntimePaths(projectDir = process.cwd()) {
  const projectRoot = resolveProjectRoot(projectDir);
  const root = path.join(projectRoot, ".formforge");
  return {
    root,
    artifacts: path.join(root, "artifacts"),
    locks: path.join(root, "locks"),
    checkpoints: path.join(root, "checkpoints"),
    evidence: path.join(root, "evidence"),
    cache: path.join(root, "cache"),
    discoveryCache: path.join(root, "cache", "discovery"),
  };
}

/**
 * Safe containment check using path.relative after optional canonicalization.
 * Never relies on naive string prefix comparison.
 * @param {string} baseDir
 * @param {string} targetPath
 * @param {{ resolveSymlinks?: boolean }} [opts]
 * @returns {boolean}
 */
export function isPathInside(baseDir, targetPath, opts = {}) {
  if (typeof baseDir !== "string" || baseDir.trim().length === 0) {
    throw badArgs("Base directory must be a non-empty string", { received: baseDir });
  }
  if (typeof targetPath !== "string" || targetPath.trim().length === 0) {
    throw badArgs("Target path must be a non-empty string", { received: targetPath });
  }
  const resolveSymlinks = opts.resolveSymlinks !== false;
  const resolvedBase = resolveSymlinks ? canonicalizeTargetPath(baseDir) : path.resolve(baseDir);
  const resolvedTarget = resolveSymlinks ? canonicalizeTargetPath(targetPath) : path.resolve(targetPath);

  const rel = path.relative(resolvedBase, resolvedTarget);
  return rel === "" || (rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel));
}

/**
 * Assert that a target path does not resolve inside the immutable SKILL_ROOT,
 * unless `allowSkillMutation` is explicitly true.
 * Throws FormforgeError with code `SKILL_IMMUTABILITY_VIOLATION` and exitCode `3`.
 * @param {string} targetPath
 * @param {{ allowSkillMutation?: boolean }} [opts]
 * @returns {string} Canonicalized target path
 */
export function assertNotInSkillRoot(targetPath, opts = {}) {
  const canonicalTarget = canonicalizeTargetPath(targetPath);
  if (opts && opts.allowSkillMutation === true) {
    return canonicalTarget;
  }
  if (isPathInside(SKILL_ROOT, canonicalTarget, { resolveSymlinks: true })) {
    throw new FormforgeError(
      `Refusing to mutate immutable skill root: ${targetPath}`,
      "SKILL_IMMUTABILITY_VIOLATION",
      3,
      {
        targetPath,
        resolvedPath: canonicalTarget,
        skillRoot: canonicalizeTargetPath(SKILL_ROOT),
      },
    );
  }
  return canonicalTarget;
}

/**
 * Enforce both skill immutability and project root containment for writable targets.
 * @param {string} projectDir
 * @param {string} targetPath
 * @param {{ allowSkillMutation?: boolean }} [opts]
 * @returns {string} Canonicalized target path
 */
export function assertWritableProjectPath(projectDir, targetPath, opts = {}) {
  const projectRoot = resolveProjectRoot(projectDir);
  const canonicalTarget = assertNotInSkillRoot(targetPath, opts);
  if (!isPathInside(projectRoot, canonicalTarget, { resolveSymlinks: true })) {
    throw new FormforgeError(
      `Target path escapes project root: ${targetPath}`,
      "PATH_OUTSIDE_PROJECT",
      3,
      {
        projectDir: projectRoot,
        targetPath,
        resolvedPath: canonicalTarget,
      },
    );
  }
  return canonicalTarget;
}

/**
 * Compatibility export: Resolve a target path inside a base directory and block traversal or symlink escape.
 * @param {string} baseDir
 * @param {string} targetRelOrAbs
 * @param {{ allowSymlink?: boolean, mustExist?: boolean }} [opts]
 */
export function resolveInside(baseDir, targetRelOrAbs, opts = {}) {
  const baseAbs = path.resolve(baseDir);
  const resolved = path.isAbsolute(targetRelOrAbs)
    ? path.resolve(targetRelOrAbs)
    : path.resolve(baseAbs, targetRelOrAbs);
  const rel = path.relative(baseAbs, resolved);
  if (rel === ".." || rel.startsWith(".." + path.sep) || path.isAbsolute(rel)) {
    throw badArgs(`Path escapes configured root: ${targetRelOrAbs}`, { baseAbs, resolved });
  }
  if (!opts.allowSymlink) {
    if (!isPathInside(baseAbs, resolved, { resolveSymlinks: true })) {
      throw badArgs(`Symlink target escapes configured root: ${targetRelOrAbs}`, { baseAbs, resolved });
    }
  }
  if (opts.mustExist && !fs.existsSync(resolved)) {
    throw badArgs(`Required path does not exist: ${resolved}`);
  }
  return resolved;
}

export function skillPath(...segments) {
  return resolveInside(SKILL_ROOT, path.join(...segments));
}

export function safeSlug(raw, fallback = "item") {
  const s = String(raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return s || fallback;
}

export function routeSlug(routePath) {
  if (!routePath || routePath === "/") return "index";
  return safeSlug(String(routePath).replace(/^\/+/, "").replace(/\//g, "_"), "route");
}

export function projectWorkspaceDir(projectRoot) {
  return path.join(path.resolve(projectRoot), ".formforge");
}

export function runDir(projectRoot, runId) {
  const s = String(runId || "");
  if (!/^[a-zA-Z0-9._-]+$/.test(s) || s === "." || s === ".." || s.includes("..")) {
    throw badArgs(`Invalid run ID: ${runId}`);
  }
  return resolveInside(projectWorkspaceDir(projectRoot), path.join("runs", s));
}
