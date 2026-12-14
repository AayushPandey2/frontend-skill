import { makeFinding } from "../evidence/report.mjs";

export function inspectBehaviorComponents(ctx) {
  const controls = ctx.snapshot?.controls || [];
  if (controls.length === 0) {
    return makeFinding({
      ruleId: "UI-001",
      inspectorId: "behavior/components",
      status: "NOT_APPLICABLE",
      route: ctx.route,
      viewport: ctx.viewport,
      observed: { reason: "No interactive controls rendered on route" },
      expected: "All rendered interactive controls retain accessible semantics and intentional styling",
      evidencePointer: ctx.evidenceFile,
      evidenceHash: ctx.evidenceHash,
      reproducibleConditions: ctx.conditions,
      correctionHint: "No interactive controls to check",
    });
  }

  const issues = [];
  for (const hit of ctx.snapshot?.inspectIssues || []) {
    if (hit.issue === "clipped-control") issues.push(hit);
  }

  for (const ctrl of controls) {
    if (!ctrl.visible) continue;
    if (!ctrl.accessibleName) {
      issues.push({ issue: "missing-accessible-name", selector: ctrl.selector, tag: ctrl.tag });
    }
    const isPrimaryTrigger = ctrl.tag === "button" && !ctrl.selector.includes("skip");
    if (isPrimaryTrigger && ctrl.bg === "rgba(0, 0, 0, 0)" && ctrl.border === "0px" && !ctrl.ref) {
      issues.push({ issue: "unstyled-applicable-button", selector: ctrl.selector });
    }
  }

  return makeFinding({
    ruleId: "UI-001",
    inspectorId: "behavior/components",
    status: issues.length === 0 ? "PASS" : "FAIL",
    route: ctx.route,
    viewport: ctx.viewport,
    observed: { controlCount: controls.length, issues },
    expected: "Every visible applicable control has accessible naming, intentional styling, and zero horizontal clipping",
    evidencePointer: ctx.evidenceFile,
    evidenceHash: ctx.evidenceHash,
    reproducibleConditions: ctx.conditions,
    correctionHint: "Add accessible names, adapted button styling, and avoid overflowing control text",
  });
}
