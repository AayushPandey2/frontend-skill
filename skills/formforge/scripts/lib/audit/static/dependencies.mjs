import fs from "node:fs";
import path from "node:path";
import { makeFinding } from "../evidence/report.mjs";
import { evaluateMotionBudget } from "../../choreography/budgets.mjs";

export function inspectStaticDependencies(ctx) {
  const issues = [];
  const manifest = ctx.manifest;
  if (!manifest?.writtenFiles?.length) {
    issues.push("Missing build/manifest.json writtenFiles");
  } else {
    for (const rel of manifest.writtenFiles) {
      if (!fs.existsSync(path.join(ctx.projectRoot, rel))) {
        issues.push(`Missing emitted file: ${rel}`);
      }
    }
  }
  const budget = evaluateMotionBudget(ctx.brief, ctx.selectedItems || []);
  if (budget.staticLimitExceeded) {
    issues.push(`Expressive static family cap exceeded (${budget.staticFamiliesCount} > ${budget.maximumStaticAllowed})`);
  }

  return makeFinding({
    ruleId: "MOT-001",
    inspectorId: "static/dependencies",
    status: issues.length === 0 ? "PASS" : "FAIL",
    route: ctx.route,
    viewport: ctx.viewport,
    observed: { issues, budget },
    expected: "All manifest dependencies exist on disk and satisfy motion-family budgets",
    evidencePointer: ctx.evidenceFile,
    evidenceHash: ctx.evidenceHash,
    reproducibleConditions: ctx.conditions,
    correctionHint: "Recompile missing dependencies or replace static expressive families",
  });
}
