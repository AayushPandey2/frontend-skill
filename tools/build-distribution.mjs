#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const SKILL_SRC = path.join(REPO_ROOT, "skills/formforge");
const DIST_ROOT = path.join(REPO_ROOT, "dist");
const DIST_SKILL = path.join(DIST_ROOT, "formforge-skill");

function shaFile(p) {
  return createHash("sha256").update(fs.readFileSync(p)).digest("hex");
}

function copyTreeFiltered(srcDir, dstDir, relBase = "", manifest = []) {
  fs.mkdirSync(dstDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir).sort()) {
    if (["node_modules", ".DS_Store", "__pycache__"].includes(entry)) continue;
    const srcPath = path.join(srcDir, entry);
    const dstPath = path.join(dstDir, entry);
    const rel = relBase ? `${relBase}/${entry}` : entry;
    const st = fs.lstatSync(srcPath);
    if (st.isSymbolicLink()) {
      throw Error(`Symlink forbidden in distributable skill package: ${rel}`);
    }
    if (st.isDirectory()) {
      copyTreeFiltered(srcPath, dstPath, rel, manifest);
    } else if (st.isFile()) {
      fs.copyFileSync(srcPath, dstPath);
      manifest.push({ path: rel, sha256: shaFile(dstPath), bytes: fs.statSync(dstPath).size });
    }
  }
  return manifest;
}

export function buildDistribution({ outDir = DIST_ROOT } = {}) {
  const skillMdPath = path.join(SKILL_SRC, "SKILL.md");
  const skillLines = fs.readFileSync(skillMdPath, "utf8").split(/\r?\n/).length;
  if (skillLines > 60) {
    throw Error(`SKILL.md exceeds 60 lines (${skillLines})`);
  }

  const targetSkillDir = path.join(path.resolve(outDir), "formforge-skill");
  fs.rmSync(targetSkillDir, { recursive: true, force: true });
  const files = copyTreeFiltered(SKILL_SRC, targetSkillDir);

  const pkg = JSON.parse(fs.readFileSync(path.join(SKILL_SRC, "package.json"), "utf8"));
  const distManifest = {
    schemaVersion: "5.0.0",
    name: pkg.name,
    version: pkg.version,
    createdAt: new Date().toISOString(),
    skillMdLines: skillLines,
    totalFiles: files.length,
    files,
  };
  fs.writeFileSync(path.join(path.resolve(outDir), "manifest.json"), JSON.stringify(distManifest, null, 2) + "\n");
  return distManifest;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("build-distribution.mjs")) {
  const m = buildDistribution();
  console.log(JSON.stringify({ ok: true, name: m.name, version: m.version, totalFiles: m.totalFiles, skillMdLines: m.skillMdLines }, null, 2));
}
