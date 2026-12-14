import { makeFinding } from "../evidence/report.mjs";

export function inspectQualityAccessibility(ctx) {
  const issues = [];
  const severeViolations = (ctx.axeViolations || []).filter((v) => v.impact === "critical" || v.impact === "serious");
  for (const v of severeViolations) {
    issues.push({ issue: "axe-violation", id: v.id, impact: v.impact, nodes: v.nodes, description: v.description });
  }

  for (const hit of ctx.snapshot?.inspectIssues || []) {
    if (hit.issue === "accessible-name-mismatch") {
      issues.push(hit);
    }
  }

  if (ctx.keyboardProbe && ctx.keyboardProbe.reachedInteractive === false && (ctx.snapshot?.controls || []).some((c) => c.visible)) {
    issues.push({ issue: "keyboard-tab-unreachable", detail: ctx.keyboardProbe });
  }

  return makeFinding({
    ruleId: "A11Y-001",
    inspectorId: "quality/accessibility",
    status: issues.length === 0 ? "PASS" : "FAIL",
    route: ctx.route,
    viewport: ctx.viewport,
    observed: {
      axeTotalViolations: (ctx.axeViolations || []).length,
      axeCriticalSeriousCount: severeViolations.length,
      keyboardProbe: ctx.keyboardProbe || null,
      issues,
    },
    expected: "Zero critical/serious axe violations, valid keyboard Tab focus, and consistent accessible names",
    evidencePointer: ctx.evidenceFile,
    evidenceHash: ctx.evidenceHash,
    reproducibleConditions: ctx.conditions,
    correctionHint: "Resolve critical/serious axe findings, ensure keyboard focusability, and align aria-label with visible text",
  });
}
