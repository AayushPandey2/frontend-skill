import { getThresholds } from "../core/config.mjs";

export const SUBSYSTEMS = Object.freeze([
  "brief",
  "dna",
  "selection",
  "catalog",
  "composition",
  "compiler",
  "state",
  "motion",
  "audit",
  "policy",
  "routing",
  "adapter",
  "evidence",
]);

const INSPECTOR_TO_SUBSYSTEM = Object.freeze({
  "static/artifacts": "compiler",
  "static/source": "compiler",
  "static/dependencies": "selection",
  "static/provenance": "catalog",
  "static/copy": "brief",
  "visual/layout": "composition",
  "visual/type": "dna",
  "visual/color": "dna",
  "visual/geometry": "adapter",
  "visual/background": "selection",
  "visual/media": "catalog",
  "visual/icons": "catalog",
  "visual/coherence": "dna",
  "behavior/components": "adapter",
  "behavior/usage": "compiler",
  "behavior/interactions": "adapter",
  "behavior/states": "state",
  "behavior/motion": "motion",
  "behavior/scenes": "motion",
  "behavior/effects": "motion",
  "behavior/diagrams": "catalog",
  "quality/accessibility": "adapter",
  "quality/responsive": "composition",
  "quality/performance": "compiler",
  "quality/resilience": "composition",
  "quality/originality": "dna",
  "evidence/capture": "evidence",
  "evidence/verify": "evidence",
});

export function classifyFailureRootCause(finding = {}) {
  if (finding.ruleId === "ROUTE-001") {
    return { subsystem: "routing", confidence: "high", reason: "Command alias or package path routing issue" };
  }
  if (finding.ruleId === "LEARN-001") {
    return { subsystem: "policy", confidence: "high", reason: "Promotion or benchmark integrity rule violation" };
  }
  const subsystem = INSPECTOR_TO_SUBSYSTEM[finding.inspectorId] || "audit";
  return {
    subsystem,
    confidence: INSPECTOR_TO_SUBSYSTEM[finding.inspectorId] ? "high" : "medium",
    reason: `Mapped from ${finding.inspectorId || "unknown"} (${finding.ruleId || "unknown"})`,
  };
}

export function evaluateImprovementStopCondition(iterations = []) {
  const thresholds = getThresholds();
  const maxIter = thresholds.maximumImprovementIterations;
  const maxNonImprove = thresholds.stopAfterConsecutiveNonImprovements;

  let consecutiveNonImproving = 0;
  for (const item of iterations) {
    if (item.outcome === "IMPROVED") consecutiveNonImproving = 0;
    else consecutiveNonImproving += 1;
  }

  const reachedMaxIterations = iterations.length >= maxIter;
  const reachedStagnation = consecutiveNonImproving >= maxNonImprove;
  return {
    shouldStop: reachedMaxIterations || reachedStagnation,
    reason: reachedMaxIterations
      ? `Reached maximumImprovementIterations (${maxIter})`
      : reachedStagnation
        ? `Stopped after ${consecutiveNonImproving} consecutive non-improving iterations (cap ${maxNonImprove})`
        : "Continue within bounded budget",
    iterationsCompleted: iterations.length,
    consecutiveNonImproving,
    maxIter,
    maxNonImprove,
  };
}
