import { makeFinding } from "../evidence/report.mjs";

export function inspectBehaviorInteractions(ctx) {
  const issues = [];

  // Fail closed on empty required assertions (fixes legacy verify-site.mjs defect)
  if (Array.isArray(ctx.requiredAssertions) && ctx.requiredAssertions.length === 0) {
    issues.push({ issue: "empty-required-assertions" });
  }

  // Fail closed on unknown task ID (fixes legacy verify-site.mjs silent skip defect)
  if (ctx.taskId) {
    const knownRouteTasks = new Set((ctx.brief?.routes || []).flatMap((r) => (r.assertions || []).map((a) => a.id)));
    if (ctx.brief?.primaryUserTask !== ctx.taskId && !knownRouteTasks.has(ctx.taskId)) {
      issues.push({ issue: "invalid-task-id", taskId: ctx.taskId });
    }
  }

  for (const err of ctx.consoleErrors || []) {
    issues.push({ issue: "console-error", message: err });
  }
  for (const err of ctx.pageErrors || []) {
    issues.push({ issue: "page-error", message: err });
  }
  for (const req of ctx.failedRequests || []) {
    issues.push({ issue: "failed-network-request", url: req.url, status: req.status });
  }

  const inter = ctx.interactionResults;
  if (inter && inter.tested > 0 && !inter.passed) {
    issues.push({ issue: "interaction-did-not-update-state", detail: inter.detail || "No DOM change observed on click" });
  }
  if (!inter || inter.tested === 0) {
    if ((ctx.snapshot?.controls || []).some((c) => c.visible && c.tag === "button")) {
      issues.push({ issue: "missing-interactive-verification" });
    }
  }

  const ok = issues.length === 0;
  return makeFinding({
    ruleId: "FUNC-001",
    inspectorId: "behavior/interactions",
    status: ok ? "PASS" : "FAIL",
    route: ctx.route,
    viewport: ctx.viewport,
    observed: {
      testedInteractions: inter?.tested || 0,
      passedInteractions: inter?.passed || false,
      consoleErrorsCount: (ctx.consoleErrors || []).length,
      pageErrorsCount: (ctx.pageErrors || []).length,
      failedRequestsCount: (ctx.failedRequests || []).length,
      issues,
    },
    expected: "All required user journeys execute cleanly with observable DOM changes and zero runtime/network errors",
    evidencePointer: ctx.evidenceFile,
    evidenceHash: ctx.evidenceHash,
    reproducibleConditions: ctx.conditions,
    correctionHint: "Fix non-working interaction handlers, console/page errors, or empty test assertions",
  });
}
