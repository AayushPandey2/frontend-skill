/**
 * Transparent 9-dimension benchmark scoring and critical failure capping model
 * for Formforge v6.0.0-beta.1.
 *
 * - Never hides severe functional or accessibility failures behind visual scores.
 * - Never treats UNAVAILABLE dimensions as 0.
 * - Never pretends subjective visual evaluations are exact scientific measurements.
 */

export const SCORING_VERSION = "1.0.0";

export const SCORING_DIMENSIONS = Object.freeze([
  "visualQuality",
  "functionalCorrectness",
  "briefAdherence",
  "responsiveQuality",
  "accessibility",
  "performance",
  "routeCompleteness",
  "creativeDistinctiveness",
  "refinementEffectiveness",
]);

export const DIMENSION_WEIGHTS = Object.freeze({
  visualQuality: 0.16,
  functionalCorrectness: 0.18,
  briefAdherence: 0.14,
  responsiveQuality: 0.12,
  accessibility: 0.12,
  performance: 0.08,
  routeCompleteness: 0.08,
  creativeDistinctiveness: 0.07,
  refinementEffectiveness: 0.05,
});

export const CRITICAL_FAILURE_CAP = 45;

function clamp100(n) {
  return Math.max(0, Math.min(100, Math.round(n * 10) / 10));
}

function makeDim({ score = null, status = "UNAVAILABLE", confidence = "LOW", evidenceCount = 0, details = {}, limitations = [] }) {
  return {
    score: score === null || score === undefined ? null : clamp100(score),
    status,
    confidence,
    evidenceCount,
    details,
    limitations,
  };
}

/**
 * Score all 9 independent dimensions from collected task evaluation artifacts.
 * Missing/unavailable evaluators stay `score: null, status: "UNAVAILABLE"`.
 */
export function scoreTaskEvaluation({
  routeReport = null,
  functionalReport = null,
  responsiveReport = null,
  accessibilityReport = null,
  performanceReport = null,
  briefReport = null,
  visualReport = null,
  distinctivenessReport = null,
  refinementReport = null,
} = {}) {
  const dimensions = {};

  // 1. Visual quality (requires external/critic multimodal report; never fabricated)
  if (visualReport && visualReport.status === "EVALUATED" && Number.isFinite(visualReport.visualQualityScore)) {
    dimensions.visualQuality = makeDim({
      score: visualReport.visualQualityScore,
      status: "EVALUATED",
      confidence: visualReport.confidence || "MEDIUM",
      evidenceCount: visualReport.evidenceCount || 0,
      details: {
        evaluatorCount: visualReport.evaluatorCount || 1,
        scoreSpread: visualReport.scoreSpread ?? 0,
        note: "Multimodal critic judgment (subjective; not a mathematical constant).",
      },
      limitations: visualReport.limitations || [],
    });
  } else {
    dimensions.visualQuality = makeDim({
      status: "UNAVAILABLE",
      confidence: "NONE",
      details: { reason: visualReport?.reason || "No multimodal visual evaluator report provided." },
      limitations: ["Visual aesthetics cannot be measured solely via CSS heuristics."],
    });
  }

  // 2. Functional correctness
  if (functionalReport && functionalReport.status === "EVALUATED") {
    const total = functionalReport.totalChecks || 0;
    const passed = functionalReport.passedChecks || 0;
    const rawScore = total > 0 ? (passed / total) * 100 : null;
    dimensions.functionalCorrectness = makeDim({
      score: rawScore,
      status: total > 0 ? "MEASURED" : "UNAVAILABLE",
      confidence: total > 0 ? "HIGH" : "LOW",
      evidenceCount: total,
      details: {
        passedChecks: passed,
        failedChecks: functionalReport.failedChecks || 0,
        timedOutChecks: functionalReport.timedOutChecks || 0,
        criticalFailures: functionalReport.criticalFailures || 0,
      },
      limitations: functionalReport.limitations || [],
    });
  } else {
    dimensions.functionalCorrectness = makeDim({
      status: "UNAVAILABLE",
      confidence: "NONE",
      details: { reason: functionalReport?.reason || "Browser functional testing did not execute." },
    });
  }

  // 3. Brief adherence
  if (briefReport && briefReport.status === "EVALUATED" && Number.isFinite(briefReport.score)) {
    dimensions.briefAdherence = makeDim({
      score: briefReport.score,
      status: "MEASURED",
      confidence: "MEDIUM",
      evidenceCount: briefReport.checkedRequirements || 0,
      details: {
        missingRequirements: briefReport.missingRequirements || [],
        incorrectRequirements: briefReport.incorrectRequirements || [],
        acceptableCreativeInterpretations: briefReport.acceptableCreativeInterpretations || [],
        unnecessaryComplexity: briefReport.unnecessaryComplexity || [],
        creativeEnhancements: briefReport.creativeEnhancements || [],
      },
      limitations: ["Automated brief checks verify structural/content presence, not subtle brand tone."],
    });
  } else {
    dimensions.briefAdherence = makeDim({ status: "UNAVAILABLE", confidence: "NONE" });
  }

  // 4. Responsive quality
  if (responsiveReport && responsiveReport.status === "EVALUATED") {
    const totalChecks = responsiveReport.totalChecks || 0;
    const overflowCount = responsiveReport.overflowCount || 0;
    const clippedCount = responsiveReport.clippedCount || 0;
    const penalty = overflowCount * 22 + clippedCount * 10;
    dimensions.responsiveQuality = makeDim({
      score: totalChecks > 0 ? Math.max(0, 100 - penalty) : null,
      status: totalChecks > 0 ? "MEASURED" : "UNAVAILABLE",
      confidence: "HIGH",
      evidenceCount: totalChecks,
      details: {
        viewportsTested: responsiveReport.viewportsTested || 0,
        overflowCount,
        clippedCount,
        screenshotsCaptured: responsiveReport.screenshotsCaptured || 0,
      },
      limitations: ["Measures overflow/clipping programmatically; subtle visual balance requires visual review."],
    });
  } else {
    dimensions.responsiveQuality = makeDim({ status: "UNAVAILABLE", confidence: "NONE" });
  }

  // 5. Accessibility (normative WCAG 2.1/2.2 distinct from advisory APCA)
  if (accessibilityReport && accessibilityReport.status === "EVALUATED") {
    const blocker = accessibilityReport.blockerCount || 0;
    const critical = accessibilityReport.criticalCount || 0;
    const major = accessibilityReport.majorCount || 0;
    const contrastFailures = accessibilityReport.wcagContrastFailures || 0;
    const penalty = blocker * 35 + critical * 20 + major * 10 + Math.min(30, contrastFailures * 8);
    dimensions.accessibility = makeDim({
      score: Math.max(0, 100 - penalty),
      status: "MEASURED",
      confidence: accessibilityReport.axeExecuted ? "HIGH" : "MEDIUM",
      evidenceCount: accessibilityReport.evaluatedPairs ?? 0,
      details: {
        wcagContrastFailures: contrastFailures,
        blockerCount: blocker,
        criticalCount: critical,
        majorCount: major,
        apcaAdvisoryPresent: Boolean(accessibilityReport.apcaAdvisory),
        manualTestingStatus: "NOT_PERFORMED",
      },
      limitations: [
        "Automated checks cover only a subset of WCAG 2.1/2.2; manual screen-reader and keyboard audits are NOT_PERFORMED.",
        "APCA Lc (when present) is advisory only and never replaces normative WCAG contrast gates.",
      ],
    });
  } else {
    dimensions.accessibility = makeDim({ status: "UNAVAILABLE", confidence: "NONE" });
  }

  // 6. Performance
  if (performanceReport && performanceReport.status === "EVALUATED") {
    const consoleErrors = performanceReport.consoleErrorCount || 0;
    const networkErrors = performanceReport.networkErrorCount || 0;
    const cls = Number.isFinite(performanceReport.cls) ? performanceReport.cls : null;
    let penalty = consoleErrors * 20 + networkErrors * 15;
    if (cls !== null && cls > 0.1) penalty += 15;
    if (cls !== null && cls > 0.25) penalty += 15;
    dimensions.performance = makeDim({
      score: Math.max(0, 100 - penalty),
      status: "MEASURED",
      confidence: "MEDIUM",
      evidenceCount: performanceReport.resourceCount ?? 0,
      details: {
        consoleErrorCount: consoleErrors,
        networkErrorCount: networkErrors,
        transferBytes: performanceReport.transferBytes ?? null,
        domContentLoadedMs: performanceReport.domContentLoadedMs ?? null,
        loadMs: performanceReport.loadMs ?? null,
        cls,
        fieldCwv: "UNAVAILABLE",
      },
      limitations: ["Lab loopback measurements only; field CWV (LCP/INP/CLS from real users) are UNAVAILABLE."],
    });
  } else {
    dimensions.performance = makeDim({ status: "UNAVAILABLE", confidence: "NONE" });
  }

  // 7. Route completeness
  if (routeReport && routeReport.status === "EVALUATED") {
    const required = routeReport.requiredCount || 0;
    const passed = routeReport.passedCount || 0;
    dimensions.routeCompleteness = makeDim({
      score: required > 0 ? (passed / required) * 100 : null,
      status: required > 0 ? "MEASURED" : "UNAVAILABLE",
      confidence: "HIGH",
      evidenceCount: required,
      details: {
        requiredRoutes: required,
        passedRoutes: passed,
        failedRoutes: routeReport.failedRoutes || [],
        historyBackVerified: Boolean(routeReport.historyBackVerified),
      },
    });
  } else {
    dimensions.routeCompleteness = makeDim({ status: "UNAVAILABLE", confidence: "NONE" });
  }

  // 8. Creative distinctiveness (only from visual critic report, never faked via CSS heuristics)
  if (distinctivenessReport && distinctivenessReport.status === "EVALUATED" && Number.isFinite(distinctivenessReport.score)) {
    dimensions.creativeDistinctiveness = makeDim({
      score: distinctivenessReport.score,
      status: "EVALUATED",
      confidence: distinctivenessReport.confidence || "MEDIUM",
      evidenceCount: distinctivenessReport.evidenceCount || 0,
      details: distinctivenessReport.details || {},
    });
  } else if (visualReport && visualReport.status === "EVALUATED" && Number.isFinite(visualReport.distinctivenessScore)) {
    dimensions.creativeDistinctiveness = makeDim({
      score: visualReport.distinctivenessScore,
      status: "EVALUATED",
      confidence: visualReport.confidence || "MEDIUM",
      evidenceCount: visualReport.evidenceCount || 0,
      details: { source: "visual-critic-report" },
    });
  } else {
    dimensions.creativeDistinctiveness = makeDim({
      status: "UNAVAILABLE",
      confidence: "NONE",
      details: { reason: "Creative distinctiveness requires multimodal/human evaluation, not heuristic formulas." },
    });
  }

  // 9. Refinement effectiveness (only when a refinement experiment actually ran)
  if (refinementReport && refinementReport.status === "EVALUATED") {
    const resolved = refinementReport.defectsResolved || 0;
    const introduced = refinementReport.defectsIntroduced || 0;
    const regHalted = Boolean(refinementReport.regressionHaltedAppropriately);
    let score = 50 + resolved * 20 - introduced * 25;
    if (refinementReport.convergedAppropriately) score += 10;
    if (regHalted) score += 10;
    dimensions.refinementEffectiveness = makeDim({
      score,
      status: "MEASURED",
      confidence: "HIGH",
      evidenceCount: refinementReport.cyclesUsed || 1,
      details: {
        defectsResolved: resolved,
        defectsIntroduced: introduced,
        cyclesUsed: refinementReport.cyclesUsed || 0,
        convergedAppropriately: Boolean(refinementReport.convergedAppropriately),
        regressionHaltedAppropriately: regHalted,
      },
    });
  } else {
    dimensions.refinementEffectiveness = makeDim({
      status: "UNAVAILABLE",
      confidence: "NONE",
      details: { reason: "No refinement experiment executed for this task." },
    });
  }

  // Check critical failure caps
  const capReasons = [];
  if (routeReport && routeReport.primaryRouteFailed) {
    capReasons.push("Primary route failed to render or returned HTTP error.");
  }
  if (functionalReport && (functionalReport.criticalFailures || 0) > 0) {
    capReasons.push(`${functionalReport.criticalFailures} critical functional interaction(s) failed.`);
  }
  if (performanceReport && (performanceReport.runtimeCrash || (performanceReport.consoleErrorCount || 0) > 0)) {
    capReasons.push("Runtime JavaScript / console error(s) detected.");
  }
  if (accessibilityReport && (accessibilityReport.blockerCount || 0) > 0) {
    capReasons.push(`${accessibilityReport.blockerCount} BLOCKER accessibility defect(s) detected.`);
  }

  // Weighted aggregation over ONLY available measured/evaluated dimensions (never treating UNAVAILABLE as 0)
  const measuredDimensions = [];
  const unavailableDimensions = [];
  let weightedSum = 0;
  let weightTotal = 0;

  for (const key of SCORING_DIMENSIONS) {
    const dim = dimensions[key];
    if (dim.score !== null && typeof dim.score === "number") {
      const w = DIMENSION_WEIGHTS[key] || 0;
      weightedSum += dim.score * w;
      weightTotal += w;
      measuredDimensions.push(key);
    } else {
      unavailableDimensions.push(key);
    }
  }

  const rawOverall = weightTotal > 0 ? clamp100(weightedSum / weightTotal) : null;
  const criticalFailureCapApplied = rawOverall !== null && capReasons.length > 0 && rawOverall > CRITICAL_FAILURE_CAP;
  const overallScore =
    rawOverall === null
      ? null
      : criticalFailureCapApplied
        ? CRITICAL_FAILURE_CAP
        : rawOverall;

  return {
    overallScore,
    rawOverallScore: rawOverall,
    criticalFailureCapApplied,
    capReasons,
    incompleteEvaluation: unavailableDimensions.length > 0,
    measuredDimensions,
    unavailableDimensions,
    aggregationMethod:
      "Weighted arithmetic mean normalized strictly over available measured/evaluated dimensions (UNAVAILABLE dimensions excluded, never treated as 0); capped at 45 when any critical route, functional, runtime JS, or BLOCKER accessibility failure occurs.",
    weights: { ...DIMENSION_WEIGHTS },
    dimensions,
  };
}
