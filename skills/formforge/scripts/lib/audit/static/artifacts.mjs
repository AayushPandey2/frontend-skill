import fs from "node:fs";
import path from "node:path";
import { getRouting } from "../../core/config.mjs";
import { SKILL_ROOT } from "../../core/paths.mjs";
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

  const ref001 = makeFinding({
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

  const routingIssues = [];
  try {
    const routing = getRouting();
    const seen = new Set();
    for (const r of routing.routes || []) {
      if (!r.handler) routingIssues.push(`Route '${r.id}' missing handler`);
      for (const alias of r.aliases || []) {
        if (seen.has(alias)) routingIssues.push(`Duplicate alias '${alias}'`);
        seen.add(alias);
      }
    }
    if (!fs.existsSync(path.join(SKILL_ROOT, "SKILL.md"))) {
      routingIssues.push("Missing SKILL.md in SKILL_ROOT");
    }
  } catch (err) {
    routingIssues.push(err.message);
  }

  const route001 = makeFinding({
    ruleId: "ROUTE-001",
    inspectorId: "static/artifacts",
    status: routingIssues.length === 0 ? "PASS" : "FAIL",
    route: ctx.route,
    viewport: ctx.viewport,
    observed: { routingIssues },
    expected: "Routing table aliases resolve uniquely without collisions and skill package root is intact",
    evidencePointer: ctx.evidenceFile,
    evidenceHash: ctx.evidenceHash,
    reproducibleConditions: ctx.conditions,
    correctionHint: "Fix duplicate aliases or missing handlers in assets/policy/routing.json",
  });

  const learnIssues = [];
  const isLearningOrBenchmark = Boolean(ctx.isBenchmark || ctx.isSkillImprovement || ctx.brief?.workflow === "improve");
  if (ctx.brief?.usedHoldoutData === true) {
    learnIssues.push("Holdout tuning forbidden during optimization or promotion");
  }
  if (ctx.brief?.holdoutStatus === "UNSEEN_EXTERNAL" && ctx.brief?.split === "disclosed") {
    learnIssues.push("Disclosed brief cannot be labeled UNSEEN_EXTERNAL");
  }
  const learn001 = makeFinding({
    ruleId: "LEARN-001",
    inspectorId: "static/artifacts",
    status: !isLearningOrBenchmark && learnIssues.length === 0
      ? "NOT_APPLICABLE"
      : learnIssues.length === 0
        ? "PASS"
        : "FAIL",
    route: ctx.route,
    viewport: ctx.viewport,
    observed: !isLearningOrBenchmark && learnIssues.length === 0
      ? { reason: "Run is not a skill-improvement or benchmark evaluation", issues: [] }
      : { issues: learnIssues, isBenchmark: Boolean(ctx.isBenchmark), isSkillImprovement: Boolean(ctx.isSkillImprovement) },
    expected: "Skill improvements and benchmarks preserve holdout integrity, non-weakened thresholds, and multi-brief evidence",
    evidencePointer: ctx.evidenceFile,
    evidenceHash: ctx.evidenceHash,
    reproducibleConditions: ctx.conditions,
    correctionHint: "Separate disclosed/unseen holdouts and remove holdout-derived tuning before promotion",
  });

  return [ref001, route001, learn001];
}
