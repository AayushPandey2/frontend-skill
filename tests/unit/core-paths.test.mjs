import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

import {
  SKILL_ROOT,
  ASSETS_ROOT,
  POLICY_ROOT,
  SCHEMAS_ROOT,
  CATALOG_ROOT,
  REFERENCES_ROOT,
  getSkillRoot,
  resolveProjectRoot,
  getRuntimePaths,
  canonicalizeTargetPath,
  isPathInside,
  assertNotInSkillRoot,
  assertWritableProjectPath,
  resolveInside,
  skillPath,
  safeSlug,
  routeSlug,
  projectWorkspaceDir,
  runDir,
} from "../../skills/formforge/scripts/lib/core/paths.mjs";
import { FormforgeError } from "../../skills/formforge/scripts/lib/core/errors.mjs";

function makeTempDir(t, prefix = "ff-paths-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("importing paths.mjs performs zero filesystem writes and resolves SKILL_ROOT from unexpected CWD", (t) => {
  const emptyCwd = makeTempDir(t, "ff-empty-cwd-");
  const moduleUrl = pathToFileURL(path.join(SKILL_ROOT, "scripts/lib/core/paths.mjs")).href;

  const res = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `import * as p from ${JSON.stringify(moduleUrl)}; console.log(JSON.stringify({ root: p.getSkillRoot() }));`,
    ],
    { cwd: emptyCwd, encoding: "utf8" },
  );

  assert.equal(res.status, 0, res.stderr);
  assert.deepEqual(fs.readdirSync(emptyCwd), [], "CWD must remain empty after import");
  const parsed = JSON.parse(res.stdout.trim());
  assert.equal(parsed.root, SKILL_ROOT);
});

test("skill root constants resolve properly without import.meta.dirname", () => {
  assert.equal(getSkillRoot(), SKILL_ROOT);
  assert.equal(fs.existsSync(SKILL_ROOT), true);
  assert.equal(ASSETS_ROOT, path.join(SKILL_ROOT, "assets"));
  assert.equal(POLICY_ROOT, path.join(ASSETS_ROOT, "policy"));
  assert.equal(SCHEMAS_ROOT, path.join(ASSETS_ROOT, "schemas"));
  assert.equal(CATALOG_ROOT, path.join(ASSETS_ROOT, "catalog"));
  assert.equal(REFERENCES_ROOT, path.join(SKILL_ROOT, "references"));
});

test("getRuntimePaths returns all expected paths under .formforge without creating directories", (t) => {
  const project = makeTempDir(t, "ff-proj-");
  const rt = getRuntimePaths(project);
  const canonicalProject = fs.realpathSync(project);
  const expectedRoot = path.join(canonicalProject, ".formforge");

  assert.equal(rt.root, expectedRoot);
  assert.equal(rt.artifacts, path.join(expectedRoot, "artifacts"));
  assert.equal(rt.locks, path.join(expectedRoot, "locks"));
  assert.equal(rt.checkpoints, path.join(expectedRoot, "checkpoints"));
  assert.equal(rt.evidence, path.join(expectedRoot, "evidence"));
  assert.equal(rt.cache, path.join(expectedRoot, "cache"));
  assert.equal(isPathInside(expectedRoot, rt.discoveryCache), true);

  assert.equal(fs.existsSync(rt.root), false, "getRuntimePaths must not create .formforge");
  assert.deepEqual(fs.readdirSync(project), []);
});

test("canonicalizeTargetPath handles relative paths, spaces, nonexistent ancestors, and symlinks", (t) => {
  const base = makeTempDir(t, "ff-canon ");
  const realBase = fs.realpathSync(base);
  const nestedWithSpaces = path.join(base, "folder with spaces", "deep non existent", "file name.json");
  assert.equal(
    canonicalizeTargetPath(nestedWithSpaces),
    path.join(realBase, "folder with spaces", "deep non existent", "file name.json"),
  );

  // Symlinked directory with nonexistent trailing segments
  const targetDir = makeTempDir(t, "ff-link-target-");
  const realTargetDir = fs.realpathSync(targetDir);
  const linkDir = path.join(base, "dir-link");
  fs.symlinkSync(targetDir, linkDir);

  assert.equal(
    canonicalizeTargetPath(path.join(linkDir, "future", "output.json")),
    path.join(realTargetDir, "future", "output.json"),
  );

  // Dangling symlink pointing into another directory
  const danglingLink = path.join(base, "dangling");
  fs.symlinkSync(path.join(targetDir, "missing-child"), danglingLink);
  assert.equal(
    canonicalizeTargetPath(path.join(danglingLink, "leaf.json")),
    path.join(realTargetDir, "missing-child", "leaf.json"),
  );

  // Relative path from current working directory
  const rel = path.relative(process.cwd(), path.join(base, "rel-file.json"));
  assert.equal(canonicalizeTargetPath(rel), path.join(realBase, "rel-file.json"));
});

test("resolveProjectRoot resolves explicit dirs, spaces, symlinks, and defaults to CWD", (t) => {
  const project = makeTempDir(t, "ff-proj space ");
  const realProject = fs.realpathSync(project);
  const linkParent = makeTempDir(t, "ff-link-parent-");
  const projectLink = path.join(linkParent, "proj-link");
  fs.symlinkSync(project, projectLink);

  assert.equal(resolveProjectRoot(project), realProject);
  assert.equal(resolveProjectRoot(projectLink), realProject);
  assert.equal(resolveProjectRoot(), canonicalizeTargetPath(process.cwd()));
  assert.throws(() => resolveProjectRoot(""), FormforgeError);
});

test("isPathInside rejects naive prefix tricks, traversal, and symlink escapes", (t) => {
  const parent = makeTempDir(t, "ff-inside-");
  const base = path.join(parent, "app");
  const sibling = path.join(parent, "app-extra");
  fs.mkdirSync(base);
  fs.mkdirSync(sibling);

  assert.equal(isPathInside(base, base), true);
  assert.equal(isPathInside(base, path.join(base, "sub", "file.json")), true);
  assert.equal(isPathInside(base, path.join(sibling, "file.json")), false);
  assert.equal(isPathInside(base, path.join(base, "..", "app-extra", "file.json")), false);

  const escapeLink = path.join(base, "escape");
  fs.symlinkSync(sibling, escapeLink);
  assert.equal(isPathInside(base, path.join(escapeLink, "file.json"), { resolveSymlinks: true }), false);
  assert.equal(isPathInside(base, path.join(escapeLink, "file.json"), { resolveSymlinks: false }), true);
});

test("assertNotInSkillRoot blocks direct, nested, and symlinked targets inside SKILL_ROOT", (t) => {
  const outside = makeTempDir(t, "ff-outside-");

  // Direct SKILL_ROOT
  assert.throws(
    () => assertNotInSkillRoot(SKILL_ROOT),
    (err) => err instanceof FormforgeError && err.code === "SKILL_IMMUTABILITY_VIOLATION" && err.exitCode === 3,
  );

  // Nonexistent nested path inside SKILL_ROOT
  assert.throws(
    () => assertNotInSkillRoot(path.join(SKILL_ROOT, "nonexistent", "file.json")),
    (err) => err instanceof FormforgeError && err.code === "SKILL_IMMUTABILITY_VIOLATION" && err.exitCode === 3,
  );

  // Symlink outside pointing into SKILL_ROOT
  const symlinkToSkill = path.join(outside, "sneaky-skill-link");
  fs.symlinkSync(SKILL_ROOT, symlinkToSkill);
  assert.throws(
    () => assertNotInSkillRoot(path.join(symlinkToSkill, "assets", "new.json")),
    (err) => err instanceof FormforgeError && err.code === "SKILL_IMMUTABILITY_VIOLATION" && err.exitCode === 3,
  );

  // Dangling symlink pointing into SKILL_ROOT
  const danglingToSkill = path.join(outside, "dangling-skill-link");
  fs.symlinkSync(path.join(SKILL_ROOT, "does-not-exist-yet"), danglingToSkill);
  assert.throws(
    () => assertNotInSkillRoot(path.join(danglingToSkill, "out.json")),
    (err) => err instanceof FormforgeError && err.code === "SKILL_IMMUTABILITY_VIOLATION" && err.exitCode === 3,
  );

  // Explicit opt-in allows mutation
  const allowed = assertNotInSkillRoot(path.join(SKILL_ROOT, "assets", "ok.json"), { allowSkillMutation: true });
  assert.equal(isPathInside(SKILL_ROOT, allowed), true);

  // Outside target is allowed
  const safePath = path.join(outside, "safe.json");
  assert.equal(assertNotInSkillRoot(safePath), canonicalizeTargetPath(safePath));
});

test("assertWritableProjectPath enforces both project containment and skill immutability", (t) => {
  const project = makeTempDir(t, "ff-writable-");
  const outside = makeTempDir(t, "ff-other-");

  const validTarget = path.join(project, ".formforge", "artifacts", "out.json");
  assert.equal(assertWritableProjectPath(project, validTarget), canonicalizeTargetPath(validTarget));

  // Outside project
  assert.throws(
    () => assertWritableProjectPath(project, path.join(outside, "bad.json")),
    (err) => err instanceof FormforgeError && err.exitCode === 3,
  );

  // Symlink inside project pointing outside
  const escapeLink = path.join(project, "escape-link");
  fs.symlinkSync(outside, escapeLink);
  assert.throws(
    () => assertWritableProjectPath(project, path.join(escapeLink, "bad.json")),
    (err) => err instanceof FormforgeError && err.exitCode === 3,
  );

  // Project set to SKILL_ROOT still blocked by skill immutability
  assert.throws(
    () => assertWritableProjectPath(SKILL_ROOT, path.join(SKILL_ROOT, ".formforge", "a.json")),
    (err) => err instanceof FormforgeError && err.code === "SKILL_IMMUTABILITY_VIOLATION" && err.exitCode === 3,
  );
});

test("legacy v5 path exports remain functional", (t) => {
  const base = makeTempDir(t, "ff-v5-");
  assert.equal(resolveInside(base, "sub/file.txt"), path.resolve(base, "sub/file.txt"));
  assert.throws(() => resolveInside(base, "../escape.txt"), /escapes configured root/);
  assert.equal(skillPath("assets", "policy"), path.join(SKILL_ROOT, "assets", "policy"));
  assert.equal(safeSlug("Hello World!"), "hello-world");
  assert.equal(routeSlug("/"), "index");
  assert.equal(routeSlug("/api/v2/users"), "api_v2_users");
  assert.equal(projectWorkspaceDir(base), path.join(path.resolve(base), ".formforge"));
  assert.equal(runDir(base, "run-01"), path.join(path.resolve(base), ".formforge", "runs", "run-01"));
});
