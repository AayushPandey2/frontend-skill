import { makeFinding } from "../evidence/report.mjs";

export function inspectBehaviorScenes(ctx) {
  const sceneCount = ctx.snapshot?.sceneCount ?? 0;
  if (sceneCount === 0) {
    return makeFinding({
      ruleId: "MOT-003",
      inspectorId: "behavior/scenes",
      status: "NOT_APPLICABLE",
      route: ctx.route,
      viewport: ctx.viewport,
      observed: { reason: "No [data-scene] scroll chapters rendered on route" },
      expected: "Rendered scroll scenes update progress cleanly on scroll, reversal, and reduced motion",
      evidencePointer: ctx.evidenceFile,
      evidenceHash: ctx.evidenceHash,
      reproducibleConditions: ctx.conditions,
      correctionHint: "No scroll scenes rendered",
    });
  }

  const probe = ctx.sceneProbes || {};
  const issues = [];
  if (!probe.progressUpdated) issues.push({ issue: "scroll-scene-progress-static" });
  if (probe.reducedMotionFallbackMissing) issues.push({ issue: "missing-reduced-motion-scene-fallback" });

  return makeFinding({
    ruleId: "MOT-003",
    inspectorId: "behavior/scenes",
    status: issues.length === 0 ? "PASS" : "FAIL",
    route: ctx.route,
    viewport: ctx.viewport,
    observed: { sceneCount, probe, issues },
    expected: "Scroll-driven scenes respond reversibly to scroll and preserve reduced-motion readability",
    evidencePointer: ctx.evidenceFile,
    evidenceHash: ctx.evidenceHash,
    reproducibleConditions: ctx.conditions,
    correctionHint: "Bind scroll progress listeners cleanly with reduced-motion static fallback",
  });
}
