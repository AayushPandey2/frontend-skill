import { makeFinding } from "../evidence/report.mjs";

export function inspectBehaviorDiagrams(ctx) {
  const diagramCount = ctx.snapshot?.diagramCount ?? 0;
  const badDiagrams = ctx.snapshot?.badDiagrams || [];

  if (diagramCount === 0) {
    return makeFinding({
      ruleId: "MED-001",
      inspectorId: "behavior/diagrams",
      status: "NOT_APPLICABLE",
      route: ctx.route,
      viewport: ctx.viewport,
      observed: { reason: "No [data-diagram] elements rendered on route" },
      expected: "Rendered diagrams provide accessible titles or aria-labels",
      evidencePointer: ctx.evidenceFile,
      evidenceHash: ctx.evidenceHash,
      reproducibleConditions: ctx.conditions,
      correctionHint: "No diagrams rendered",
    });
  }

  return makeFinding({
    ruleId: "MED-001",
    inspectorId: "behavior/diagrams",
    status: badDiagrams.length === 0 ? "PASS" : "FAIL",
    route: ctx.route,
    viewport: ctx.viewport,
    observed: { diagramCount, badDiagrams },
    expected: "Every rendered diagram provides accessible labeling",
    evidencePointer: ctx.evidenceFile,
    evidenceHash: ctx.evidenceHash,
    reproducibleConditions: ctx.conditions,
    correctionHint: "Add aria-label or descriptive <title> to every [data-diagram]",
  });
}
