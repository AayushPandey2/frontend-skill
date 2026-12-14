import fs from "node:fs";
import { makeFinding } from "./report.mjs";

export function inspectEvidenceCapture(ctx) {
  const shots = ctx.screenshots || [];
  const missing = shots.filter((s) => !s.path || !fs.existsSync(s.path) || fs.statSync(s.path).size === 0);
  const paths = shots.map((s) => s.path);
  const duplicates = paths.filter((p, i) => paths.indexOf(p) !== i);

  const ok = shots.length > 0 && missing.length === 0 && duplicates.length === 0;
  return makeFinding({
    ruleId: "AUD-001",
    inspectorId: "evidence/capture",
    status: ok ? "PASS" : "FAIL",
    route: ctx.route,
    viewport: ctx.viewport,
    observed: { count: shots.length, missing: missing.map((m) => m.path), duplicates },
    expected: "Every route/viewport/state screenshot exists, is non-empty, and has a unique non-overwritten path",
    evidencePointer: ctx.evidenceFile,
    evidenceHash: ctx.evidenceHash,
    reproducibleConditions: ctx.conditions,
    correctionHint: "Capture unique non-empty screenshots per route/viewport/state",
  });
}
