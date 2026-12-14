import { makeFinding } from "../evidence/report.mjs";

export function inspectBehaviorStates(ctx) {
  const controls = (ctx.snapshot?.controls || []).filter((c) => c.visible);
  if (controls.length === 0) {
    return makeFinding({
      ruleId: "UI-003",
      inspectorId: "behavior/states",
      status: "NOT_APPLICABLE",
      route: ctx.route,
      viewport: ctx.viewport,
      observed: { reason: "No visible interactive controls to verify state transitions" },
      expected: "Interactive controls support initial, focus-visible, active, and clean settled states",
      evidencePointer: ctx.evidenceFile,
      evidenceHash: ctx.evidenceHash,
      reproducibleConditions: ctx.conditions,
      correctionHint: "No visible controls present",
    });
  }

  const probe = ctx.stateProbes || {};
  const issues = [];
  if (probe.stuckLoadingCount > 0) {
    issues.push({ issue: "stuck-loading-state", count: probe.stuckLoadingCount });
  }
  if (probe.focusWorked === false) {
    issues.push({ issue: "focus-state-unreachable" });
  }
  if (probe.disabledWronglyInteractive) {
    issues.push({ issue: "disabled-control-activated" });
  }

  return makeFinding({
    ruleId: "UI-003",
    inspectorId: "behavior/states",
    status: issues.length === 0 ? "PASS" : "FAIL",
    route: ctx.route,
    viewport: ctx.viewport,
    observed: { probe, issues },
    expected: "Controls transition cleanly across focus/active states without stuck loading indicators",
    evidencePointer: ctx.evidenceFile,
    evidenceHash: ctx.evidenceHash,
    reproducibleConditions: ctx.conditions,
    correctionHint: "Ensure keyboard focus reaches controls and async/loading states resolve",
  });
}
