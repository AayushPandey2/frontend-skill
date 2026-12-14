import fs from "node:fs";
import path from "node:path";
import { badArgs } from "./errors.mjs";

/**
 * Canonical installed skill root, resolved strictly from module location (never CWD).
 */
export const SKILL_ROOT = path.resolve(import.meta.dirname, "../../..");
export const ASSETS_ROOT = path.join(SKILL_ROOT, "assets");
export const POLICY_ROOT = path.join(ASSETS_ROOT, "policy");
export const SCHEMAS_ROOT = path.join(ASSETS_ROOT, "schemas");
export const CATALOG_ROOT = path.join(ASSETS_ROOT, "catalog");
export const REFERENCES_ROOT = path.join(SKILL_ROOT, "references");

/**
 * Resolve a target path inside a base directory and block traversal or symlink escape.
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
  if (!opts.allowSymlink && fs.existsSync(resolved)) {
    const baseReal = fs.existsSync(baseAbs) ? fs.realpathSync(baseAbs) : baseAbs;
    const real = fs.realpathSync(resolved);
    const realRel = path.relative(baseReal, real);
    if (realRel === ".." || realRel.startsWith(".." + path.sep) || path.isAbsolute(realRel)) {
      throw badArgs(`Symlink target escapes configured root: ${targetRelOrAbs}`, { baseReal, real });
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
  if (!/^[a-zA-Z0-9._-]+$/.test(String(runId || ""))) {
    throw badArgs(`Invalid run ID: ${runId}`);
  }
  return resolveInside(projectWorkspaceDir(projectRoot), path.join("runs", runId));
}
