import fs from "node:fs";
import path from "node:path";
import { badArgs } from "../core/errors.mjs";
import { writeAtomic } from "../core/io.mjs";
import { resolveInside } from "../core/paths.mjs";
import { createRollbackSnapshot, restoreRollbackSnapshot, verifyProtectedInvariants } from "./protect.mjs";
import { compareSurgeryDiff } from "./compare.mjs";

export function applyScopedPatches({ scope, patches = [] } = {}) {
  if (!scope) throw badArgs("applyScopedPatches requires scope");
  for (const p of patches) {
    const abs = resolveInside(scope.projectRoot, p.file);
    const rel = path.relative(scope.projectRoot, abs).split(path.sep).join("/");
    if (!scope.allowedFiles.has(rel) || scope.protectedFiles.has(rel)) {
      throw badArgs(`Surgery patch rejected: '${rel}' is outside allowed scope or protected`);
    }
  }

  const tracked = [...new Set([...scope.allowedFiles, ...scope.protectedFiles])];
  const before = createRollbackSnapshot(scope.projectRoot, tracked);

  try {
    for (const p of patches) {
      const abs = resolveInside(scope.projectRoot, p.file);
      if (typeof p.content === "string") {
        writeAtomic(abs, p.content);
      } else if (typeof p.target === "string" && typeof p.replacement === "string") {
        const cur = fs.existsSync(abs) ? fs.readFileSync(abs, "utf8") : "";
        if (!cur.includes(p.target)) {
          throw badArgs(`Surgery target snippet not found in '${p.file}'`);
        }
        writeAtomic(abs, cur.replace(p.target, p.replacement));
      } else {
        throw badArgs(`Invalid patch specification for '${p.file}'`);
      }
    }
    verifyProtectedInvariants(scope, before);
  } catch (err) {
    restoreRollbackSnapshot(before);
    throw err;
  }

  const after = createRollbackSnapshot(scope.projectRoot, tracked);
  return {
    ok: true,
    appliedCount: patches.length,
    diff: compareSurgeryDiff(before, after),
  };
}
