import { makeFinding } from "../evidence/report.mjs";

export function inspectVisualBackground(ctx) {
  const plan = ctx.backgroundPlan;
  const issues = [];

  if (!plan) {
    issues.push({ issue: "missing-background-plan" });
    return makeFinding({
      ruleId: "BKG-001",
      inspectorId: "visual/background",
      status: "FAIL",
      route: ctx.route,
      viewport: ctx.viewport,
      observed: { issues },
      expected: "Planned background or explicit flat treatment renders visibly",
      evidencePointer: ctx.evidenceFile,
      evidenceHash: ctx.evidenceHash,
      reproducibleConditions: ctx.conditions,
      correctionHint: "Generate background-plan.json and compile selected background styles",
    });
  }

  const rendered = ctx.snapshot?.backgrounds || [];
  const isPlain =
    plan.intentionalPlainSurface === true ||
    plan.explicitPlain === true ||
    plan.selectedId === "explicit-plain";
  const plannedId = plan.selectedBackgroundId || plan.selectedId || (isPlain ? "explicit-plain" : null);
  if (!isPlain && rendered.length === 0) {
    issues.push({
      issue: "planned-background-not-rendered",
      plannedId,
      renderedCount: 0,
    });
  }

  return makeFinding({
    ruleId: "BKG-001",
    inspectorId: "visual/background",
    status: issues.length === 0 ? "PASS" : "FAIL",
    route: ctx.route,
    viewport: ctx.viewport,
    observed: {
      plannedId,
      renderedCount: rendered.length,
      rendered,
      issues,
    },
    expected: "Planned background treatment renders cleanly without blank override",
    evidencePointer: ctx.evidenceFile,
    evidenceHash: ctx.evidenceHash,
    reproducibleConditions: ctx.conditions,
    correctionHint: "Apply planned background class/CSS token and recompile",
  });
}
