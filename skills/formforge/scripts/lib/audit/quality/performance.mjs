import { makeFinding } from "../evidence/report.mjs";

export function inspectQualityPerformance(ctx) {
  const transferBytes = ctx.snapshot?.transferBytes ?? 0;
  const maxBytes = ctx.domainProfile?.performanceMaxBytes ?? 2000000;
  const lcpMs = ctx.snapshot?.lcpMs ?? null;
  const cls = ctx.snapshot?.cls ?? 0;
  const issues = [];

  if (transferBytes > maxBytes) {
    issues.push({ issue: "transfer-budget-exceeded", transferBytes, maxBytes });
  }

  return makeFinding({
    ruleId: "PERF-001",
    inspectorId: "quality/performance",
    status: issues.length === 0 ? "PASS" : "FAIL",
    route: ctx.route,
    viewport: ctx.viewport,
    observed: {
      measurementClass: "lab-local",
      transferBytes,
      maxBytes,
      lcpMs,
      cls,
      issues,
    },
    expected: `Total transfer payload <= ${maxBytes} bytes with honest lab LCP/CLS recording`,
    evidencePointer: ctx.evidenceFile,
    evidenceHash: ctx.evidenceHash,
    reproducibleConditions: ctx.conditions,
    correctionHint: "Reduce payload size or asset weight within active domain budget",
  });
}
