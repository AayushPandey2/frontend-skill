import path from "node:path";
import { badArgs } from "../core/errors.mjs";
import { projectWorkspaceDir, resolveInside } from "../core/paths.mjs";

export function createSurgeryScope({
  projectRoot,
  allowedFiles = [],
  protectedFiles = [],
  protectedRoutes = [],
  protectedSelectors = [],
  userPins = {},
} = {}) {
  if (!projectRoot) throw badArgs("Surgery scope requires projectRoot");
  const absProject = path.resolve(projectRoot);
  const wsDir = projectWorkspaceDir(absProject);

  const normalizeRel = (f) => {
    const abs = resolveInside(absProject, f);
    const relFromWs = path.relative(wsDir, abs);
    if (!relFromWs || (!relFromWs.startsWith("..") && !path.isAbsolute(relFromWs))) {
      throw badArgs(`Surgery scope cannot target .formforge workspace: ${f}`);
    }
    return path.relative(absProject, abs).split(path.sep).join("/");
  };

  return {
    projectRoot: absProject,
    allowedFiles: new Set(allowedFiles.map(normalizeRel)),
    protectedFiles: new Set(protectedFiles.map(normalizeRel)),
    protectedRoutes: [...protectedRoutes],
    protectedSelectors: [...protectedSelectors],
    userPins: { ...userPins },
  };
}
