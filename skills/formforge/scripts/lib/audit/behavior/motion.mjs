import { makeFinding } from "../evidence/report.mjs";

export function inspectBehaviorMotion(ctx) {
  const probe = ctx.motionProbes;
  const profile = ctx.brief?.motionProfile || "product";

  if (!probe) {
    return makeFinding({
      ruleId: "MOT-002",
      inspectorId: "behavior/motion",
      status: profile === "quiet" ? "NOT_APPLICABLE" : "FAIL",
      route: ctx.route,
      viewport: ctx.viewport,
      observed: { reason: "Motion runtime probe missing", profile },
      expected: "Declared motion runs with observable deltas, safe interruption, and reduced-motion compliance",
      evidencePointer: ctx.evidenceFile,
      evidenceHash: ctx.evidenceHash,
      reproducibleConditions: ctx.conditions,
      correctionHint: "Execute motion probe and verify prefers-reduced-motion compliance",
    });
  }

  if (probe.applicable === false && profile === "quiet") {
    return makeFinding({
      ruleId: "MOT-002",
      inspectorId: "behavior/motion",
      status: "NOT_APPLICABLE",
      route: ctx.route,
      viewport: ctx.viewport,
      observed: { reason: "Quiet profile with zero animated targets", profile },
      expected: "Quiet builds remain restrained unless explicit transitions are declared",
      evidencePointer: ctx.evidenceFile,
      evidenceHash: ctx.evidenceHash,
      reproducibleConditions: ctx.conditions,
      correctionHint: "No animated instances declared",
    });
  }

  const issues = [];
  if (probe.declaredMotionWithoutDelta) {
    issues.push({ issue: "declared-motion-without-observable-delta", detail: probe.deltaDetail });
  }
  if (probe.interruptionFailed) {
    issues.push({ issue: "rapid-interruption-unstable", detail: probe.interruptionDetail });
  }
  if (probe.reducedMotionViolated) {
    issues.push({
      issue: "reduced-motion-not-respected",
      runningAnimationsUnderReduce: probe.reducedMotionRunningAnimations,
      transitionDurationUnderReduce: probe.reducedMotionTransitionDuration,
    });
  }
  if (probe.duplicateTracePaths > 0) {
    issues.push({ issue: "overwritten-motion-trace-path", duplicateTracePaths: probe.duplicateTracePaths });
  }

  return makeFinding({
    ruleId: "MOT-002",
    inspectorId: "behavior/motion",
    status: issues.length === 0 ? "PASS" : "FAIL",
    route: ctx.route,
    viewport: ctx.viewport,
    observed: { probe, issues },
    expected: "Observable transition deltas, clean interruption handling, zero active animations under prefers-reduced-motion, unique evidence paths",
    evidencePointer: ctx.evidenceFile,
    evidenceHash: ctx.evidenceHash,
    reproducibleConditions: ctx.conditions,
    correctionHint: "Ensure motion produces measurable deltas, survives rapid clicks, and collapses under prefers-reduced-motion",
  });
}
