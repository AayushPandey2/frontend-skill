import { makeFinding } from "../evidence/report.mjs";

export function inspectVisualIcons(ctx) {
  const svgCount = ctx.snapshot?.svgCount ?? 0;
  const badIcons = ctx.snapshot?.badIcons || [];

  if (svgCount === 0) {
    return makeFinding({
      ruleId: "MED-001",
      inspectorId: "visual/icons",
      status: "NOT_APPLICABLE",
      route: ctx.route,
      viewport: ctx.viewport,
      observed: { reason: "No visible <svg> elements rendered on route" },
      expected: "All non-hidden rendered SVGs provide aria-label or <title>",
      evidencePointer: ctx.evidenceFile,
      evidenceHash: ctx.evidenceHash,
      reproducibleConditions: ctx.conditions,
      correctionHint: "No rendered SVGs to check",
    });
  }

  return makeFinding({
    ruleId: "MED-001",
    inspectorId: "visual/icons",
    status: badIcons.length === 0 ? "PASS" : "FAIL",
    route: ctx.route,
    viewport: ctx.viewport,
    observed: { svgCount, badIcons },
    expected: "Zero unlabeled visible non-decorative SVGs",
    evidencePointer: ctx.evidenceFile,
    evidenceHash: ctx.evidenceHash,
    reproducibleConditions: ctx.conditions,
    correctionHint: "Add aria-label, <title>, or aria-hidden='true' for purely decorative SVGs",
  });
}
