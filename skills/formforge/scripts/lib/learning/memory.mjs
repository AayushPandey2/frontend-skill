import fs from "node:fs";
import path from "node:path";
import { badArgs } from "../core/errors.mjs";
import { ensureDir, readJson, writeJsonAtomic } from "../core/io.mjs";
import { projectWorkspaceDir, resolveInside, SKILL_ROOT } from "../core/paths.mjs";

function assertNotInsideSkillRoot(targetPath) {
  const absTarget = path.resolve(targetPath);
  const absSkill = path.resolve(SKILL_ROOT);
  const rel = path.relative(absSkill, absTarget);
  if (!rel || (!rel.startsWith("..") && !path.isAbsolute(rel))) {
    throw badArgs(`Refusing to mutate installed SKILL_ROOT during project memory write: ${absTarget}`);
  }
}

export function projectMemoryDir(projectRoot) {
  if (!projectRoot) throw badArgs("projectRoot is required for project memory");
  const memDir = path.join(projectWorkspaceDir(projectRoot), "memory");
  assertNotInsideSkillRoot(memDir);
  ensureDir(memDir);
  return memDir;
}

function appendProjectRecord(projectRoot, fileName, entry) {
  const memDir = projectMemoryDir(projectRoot);
  const target = resolveInside(memDir, fileName);
  assertNotInsideSkillRoot(target);
  const current = fs.existsSync(target) ? readJson(target) : { schemaVersion: "5.0.0", records: [] };
  const next = {
    schemaVersion: "5.0.0",
    updatedAt: new Date().toISOString(),
    records: [...(current.records || []), { ...entry, recordedAt: new Date().toISOString() }],
  };
  writeJsonAtomic(target, next);
  return next;
}

export function recordProjectPreference(projectRoot, pref) {
  return appendProjectRecord(projectRoot, "preferences.json", pref);
}

export function recordPositiveMechanism(projectRoot, mech) {
  return appendProjectRecord(projectRoot, "positive-mechanisms.json", mech);
}

export function recordNegativeAntiPattern(projectRoot, antiPattern) {
  return appendProjectRecord(projectRoot, "negative-antipatterns.json", antiPattern);
}

export function loadProjectMemory(projectRoot) {
  const memDir = projectMemoryDir(projectRoot);
  const load = (name) => {
    const f = resolveInside(memDir, name);
    return fs.existsSync(f) ? readJson(f).records || [] : [];
  };
  return {
    memoryDir: memDir,
    preferences: load("preferences.json"),
    positiveMechanisms: load("positive-mechanisms.json"),
    negativeAntiPatterns: load("negative-antipatterns.json"),
  };
}
