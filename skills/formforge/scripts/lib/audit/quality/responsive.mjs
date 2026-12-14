import { makeFinding } from "../evidence/report.mjs";

export function inspectQualityResponsive(ctx) {
  const tolerance = ctx.thresholds?.horizontalOverflowTolerancePx ?? 0;
  const initialOverflow = ctx.snapshot?.overflow ?? 0;
  const postOverflow = ctx.postInteractionOverflow ?? initialOverflow;
  const canonicalWidths = ctx.thresholds?.viewports || [];
  const issues = [];

  if (initialOverflow > tolerance) {
    issues.push({ issue: "horizontal-overflow-initial", overflowPx: initialOverflow, tolerance });
  }
  if (postOverflow > tolerance) {
    issues.push({ issue: "horizontal-overflow-after-interaction", overflowPx: postOverflow, tolerance });
  }
  if (Array.isArray(ctx.auditedViewports)) {
    const missing = canonicalWidths.filter((w) => !ctx.auditedViewports.includes(w));
    if (missing.length > 0) {
      issues.push({ issue: "missing-canonical-viewports", missing });
    }
  }

  return makeFinding({
    ruleId: "RESP-001",
    inspectorId: "quality/responsive",
    status: issues.length === 0 ? "PASS" : "FAIL",
    route: ctx.route,
    viewport: ctx.viewport,
    observed: {
      width: ctx.snapshot?.width || ctx.viewport,
      initialOverflow,
      postInteractionOverflow: postOverflow,
      tolerance,
      issues,
    },
    expected: `Zero horizontal overflow (> ${tolerance}px) before/after interaction across canonical viewports`,
    evidencePointer: ctx.evidenceFile,
    evidenceHash: ctx.evidenceHash,
    reproducibleConditions: ctx.conditions,
    correctionHint: "Fix grid/flex min-width wrapping or overflowing elements at narrow viewports",
  });
}
