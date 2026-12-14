import fs from "node:fs";
import path from "node:path";
import { validationFailure } from "../core/errors.mjs";
import { sha256 } from "../core/hash.mjs";
import { writeAtomic } from "../core/io.mjs";
import { resolveInside } from "../core/paths.mjs";

export function createRollbackSnapshot(projectRoot, files = []) {
  const absProject = path.resolve(projectRoot);
  const entries = {};
  for (const rel of files) {
    const abs = resolveInside(absProject, rel);
    const norm = path.relative(absProject, abs).split(path.sep).join("/");
    entries[norm] = fs.existsSync(abs)
      ? { exists: true, content: fs.readFileSync(abs, "utf8"), sha256: sha256(fs.readFileSync(abs)) }
      : { exists: false, content: null, sha256: null };
  }
  return { projectRoot: absProject, entries };
}

export function restoreRollbackSnapshot(snapshot) {
  for (const [rel, rec] of Object.entries(snapshot.entries || {})) {
    const abs = resolveInside(snapshot.projectRoot, rel);
    if (!rec.exists) {
      fs.rmSync(abs, { force: true });
    } else {
      writeAtomic(abs, rec.content);
    }
  }
}

export function verifyProtectedInvariants(scope, beforeProtectedSnapshot) {
  for (const rel of scope.protectedFiles || []) {
    const abs = resolveInside(scope.projectRoot, rel);
    const prev = beforeProtectedSnapshot.entries[rel];
    const nowHash = fs.existsSync(abs) ? sha256(fs.readFileSync(abs)) : null;
    if ((prev?.sha256 ?? null) !== nowHash) {
      throw validationFailure(`Protected file '${rel}' was mutated during scoped surgery`);
    }
  }
  for (const sel of scope.protectedSelectors || []) {
    for (const rel of scope.allowedFiles || []) {
      const abs = resolveInside(scope.projectRoot, rel);
      const prev = beforeProtectedSnapshot.entries[rel];
      if (prev?.exists && prev.content.includes(sel)) {
        const after = fs.existsSync(abs) ? fs.readFileSync(abs, "utf8") : "";
        if (!after.includes(sel)) {
          throw validationFailure(`Protected selector '${sel}' was removed from '${rel}'`);
        }
      }
    }
  }
}
