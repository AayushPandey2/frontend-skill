#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const DEFAULT_SRC = path.join(REPO_ROOT, "skills/formforge");
const MANIFEST_NAME = ".formforge-install-manifest.json";

function shaFile(p) {
  return createHash("sha256").update(fs.readFileSync(p)).digest("hex");
}

function collectFiles(dir, relBase = "") {
  const out = [];
  for (const name of fs.readdirSync(dir).sort()) {
    if (["node_modules", ".DS_Store", "__pycache__"].includes(name)) continue;
    const full = path.join(dir, name);
    const rel = relBase ? `${relBase}/${name}` : name;
    const st = fs.lstatSync(full);
    if (st.isSymbolicLink()) throw Error(`Symlink forbidden in install tree: ${rel}`);
    if (st.isDirectory()) out.push(...collectFiles(full, rel));
    else if (st.isFile()) out.push({ src: full, rel });
  }
  return out;
}

export function installSkill({ sourceDir = DEFAULT_SRC, targetDir, dryRun = false } = {}) {
  if (!targetDir) throw Error("targetDir is required");
  const absTarget = path.resolve(targetDir);
  const absSource = path.resolve(sourceDir);
  const list = collectFiles(absSource);

  if (dryRun) {
    return { ok: true, dryRun: true, targetDir: absTarget, plannedCount: list.length, plannedFiles: list.map((x) => x.rel) };
  }

  const copied = [];
  try {
    fs.mkdirSync(absTarget, { recursive: true });
    for (const item of list) {
      const dst = path.join(absTarget, item.rel);
      const dstResolved = path.resolve(dst);
      if (!dstResolved.startsWith(absTarget + path.sep)) {
        throw Error(`Refusing path outside targetDir: ${item.rel}`);
      }
      fs.mkdirSync(path.dirname(dstResolved), { recursive: true });
      fs.copyFileSync(item.src, dstResolved);
      copied.push({ path: item.rel, sha256: shaFile(dstResolved) });
    }
    const manifest = {
      schemaVersion: "5.0.0",
      installedAt: new Date().toISOString(),
      targetDir: absTarget,
      files: copied,
    };
    fs.writeFileSync(path.join(absTarget, MANIFEST_NAME), JSON.stringify(manifest, null, 2) + "\n");
    return { ok: true, dryRun: false, targetDir: absTarget, installedCount: copied.length };
  } catch (err) {
    // Rollback own copied files cleanly on failure
    for (const c of copied) {
      fs.rmSync(path.join(absTarget, c.path), { force: true });
    }
    throw err;
  }
}

export function uninstallSkill(targetDir) {
  const absTarget = path.resolve(targetDir);
  const manifestPath = path.join(absTarget, MANIFEST_NAME);
  if (!fs.existsSync(manifestPath)) {
    throw Error(`No install manifest found at ${manifestPath}`);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  let removed = 0;
  for (const f of manifest.files || []) {
    const p = path.resolve(absTarget, f.path);
    if (!p.startsWith(absTarget + path.sep)) continue;
    if (fs.existsSync(p)) {
      fs.rmSync(p, { force: true });
      removed += 1;
    }
  }
  fs.rmSync(manifestPath, { force: true });
  return { ok: true, removedCount: removed, targetDir: absTarget };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("install-smoke.mjs")) {
  const args = process.argv.slice(2);
  const flag = (name) => {
    const idx = args.indexOf(name);
    return idx >= 0 && args[idx + 1] && !args[idx + 1].startsWith("--") ? args[idx + 1] : null;
  };
  const target = flag("--target");
  if (!target) {
    console.error("Usage: install-smoke.mjs --target PATH [--dry-run] [--uninstall]");
    process.exit(2);
  }
  if (args.includes("--uninstall")) {
    console.log(JSON.stringify(uninstallSkill(target), null, 2));
  } else {
    console.log(JSON.stringify(installSkill({ targetDir: target, dryRun: args.includes("--dry-run") }), null, 2));
  }
}
