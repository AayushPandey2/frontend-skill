import { makeFinding } from "../evidence/report.mjs";

export function inspectBehaviorEffects(ctx) {
  const canvasCount = ctx.snapshot?.canvasCount ?? 0;
  const webglContexts = ctx.snapshot?.webglContexts ?? 0;
  const maxDesktop = ctx.thresholds?.maximumDesktopImmersiveWebGLContexts ?? 4;
  const maxForProfile = ctx.viewport < 768
    ? 1
    : Math.min(maxDesktop, ctx.motionProfileSpec?.maxWebglContexts ?? maxDesktop);

  if (webglContexts > maxForProfile) {
    return makeFinding({
      ruleId: "FX-001",
      inspectorId: "behavior/effects",
      status: "FAIL",
      route: ctx.route,
      viewport: ctx.viewport,
      observed: { webglContexts, maxAllowed: maxForProfile, canvasCount },
      expected: `Active WebGL contexts <= ${maxForProfile} at viewport ${ctx.viewport}px`,
      evidencePointer: ctx.evidenceFile,
      evidenceHash: ctx.evidenceHash,
      reproducibleConditions: ctx.conditions,
      correctionHint: "Consolidate or cap WebGL canvases and clean up unused contexts",
    });
  }

  if (canvasCount === 0 && webglContexts === 0) {
    return makeFinding({
      ruleId: "FX-001",
      inspectorId: "behavior/effects",
      status: "NOT_APPLICABLE",
      route: ctx.route,
      viewport: ctx.viewport,
      observed: { reason: "No <canvas> or WebGL contexts active on route" },
      expected: "Active canvases stay within GPU context caps, paint non-blank output, and expose fallbacks",
      evidencePointer: ctx.evidenceFile,
      evidenceHash: ctx.evidenceHash,
      reproducibleConditions: ctx.conditions,
      correctionHint: "No canvas effects present",
    });
  }

  const probe = ctx.effectProbes || {};
  const issues = [];
  if (probe.blankCanvas) issues.push({ issue: "blank-canvas-rendered" });
  if (probe.missingFallback) issues.push({ issue: "missing-nogpu-fallback" });

  return makeFinding({
    ruleId: "FX-001",
    inspectorId: "behavior/effects",
    status: issues.length === 0 ? "PASS" : "FAIL",
    route: ctx.route,
    viewport: ctx.viewport,
    observed: { canvasCount, webglContexts, maxAllowed: maxForProfile, probe, issues },
    expected: "Canvas/WebGL effects paint non-blank pixels within budget and expose safe no-GPU fallback",
    evidencePointer: ctx.evidenceFile,
    evidenceHash: ctx.evidenceHash,
    reproducibleConditions: ctx.conditions,
    correctionHint: "Verify shader/canvas rendering and provide static accessible fallback content",
  });
}
