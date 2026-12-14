import fs from "node:fs";
import path from "node:path";
import { validateSchema } from "../../core/schema.mjs";
import { makeFinding } from "../evidence/report.mjs";

export function inspectStaticArtifacts(ctx) {
  const issues = [];
  const required = [
    ["plan/brief.json", "brief"],
    ["plan/design-dna.json", "design-dna"],
    ["plan/concepts.json", "concepts"],
    ["plan/inventory.json", "inventory"],
    ["selection/scores.json", "selection"],
    ["plan/design-ir.json", "design-ir"],
    ["build/usage.json", "usage"],
  ];

  for (const [rel, schema] of required) {
    const full = path.join(ctx.runRoot, rel);
    if (!fs.existsSync(full)) {
      issues.push(`Missing required artifact: ${rel}`);
      continue;
    }
    let parsed;
    try {
      parsed = JSON.parse(fs.readFileSync(full, "utf8"));
    } catch (e) {
      issues.push(`${rel}: malformed JSON (${e.message})`);
      continue;
    }
    const res = validateSchema(schema, parsed);
    if (!res.valid) issues.push(`${rel}: ${res.errors.join("; ")}`);
  }

  const sel = ctx.selection;
  if (!sel || sel.evaluatedCandidates.length === 0) {
    issues.push("Selection evaluatedCandidates is empty");
  }
  if (!ctx.backgroundPlan || ctx.backgroundPlan.evaluatedCount === 0) {
    issues.push("Background plan missing full candidate evaluation");
  }

  return makeFinding({
    ruleId: "REF-001",
    inspectorId: "static/artifacts",
    status: issues.length === 0 ? "PASS" : "FAIL",
    route: ctx.route,
    viewport: ctx.viewport,
    observed: { issues },
    expected: "All required planning, selection, background, IR, and usage artifacts exist and validate against schemas",
    evidencePointer: ctx.evidenceFile,
    evidenceHash: ctx.evidenceHash,
    reproducibleConditions: ctx.conditions,
    correctionHint: "Regenerate missing planning or selection artifacts cleanly",
  });
}
