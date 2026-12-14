import { makeFinding } from "../evidence/report.mjs";

export function inspectQualityResilience(ctx) {
  const probe = ctx.resilienceProbes;
  if (!probe) {
    return makeFinding({
      ruleId: "RESP-001",
      inspectorId: "quality/resilience",
      status: "NOT_APPLICABLE",
      route: ctx.route,
      viewport: ctx.viewport,
      observed: { reason: "Resilience stress probe skipped on non-representative viewport" },
      expected: "Layout tolerates 200% text zoom, long compound strings, RTL, and orientation changes",
      evidencePointer: ctx.evidenceFile,
      evidenceHash: ctx.evidenceHash,
      reproducibleConditions: ctx.conditions,
      correctionHint: "Run resilience stress probes on representative desktop/mobile viewports",
    });
  }

  const tolerance = ctx.thresholds?.horizontalOverflowTolerancePx ?? 0;
  const issues = [];
  if (probe.zoom200Overflow > tolerance) {
    issues.push({ issue: "text-zoom-200-overflow", overflowPx: probe.zoom200Overflow });
  }
  if (probe.longWordOverflow > tolerance) {
    issues.push({ issue: "long-word-overflow", overflowPx: probe.longWordOverflow });
  }
  if (probe.rtlOverflow > tolerance) {
    issues.push({ issue: "rtl-overflow", overflowPx: probe.rtlOverflow });
  }
  if (probe.orientationOverflow > tolerance) {
    issues.push({ issue: "orientation-swap-overflow", overflowPx: probe.orientationOverflow });
  }

  return makeFinding({
    ruleId: "RESP-001",
    inspectorId: "quality/resilience",
    status: issues.length === 0 ? "PASS" : "FAIL",
    route: ctx.route,
    viewport: ctx.viewport,
    observed: { probe, issues },
    expected: "Zero unintended overflow across 200% text zoom, long compound strings, RTL direction, and landscape orientation",
    evidencePointer: ctx.evidenceFile,
    evidenceHash: ctx.evidenceHash,
    reproducibleConditions: ctx.conditions,
    correctionHint: "Add overflow-wrap: anywhere, flexible grid tracks, and logical margins for stress resilience",
  });
}
