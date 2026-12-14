import { getThresholds } from "../core/config.mjs";

/**
 * Arbitrate multiple review reports and deterministic policy results.
 * The arbiter NEVER waives mandatory deterministic failures.
 */
export function arbitrateReviews(reviews = [], policyEval = { mandatoryFailures: 0, results: [] }) {
  const thresholds = getThresholds();
  const minScore = thresholds.minimumFullReviewScore;
  const validReviews = reviews.filter((r) => r.independenceLevel !== "SELF_REVIEW");
  const mandatoryFailCount = policyEval.mandatoryFailures ?? policyEval.results.filter((r) => r.status === "FAIL").length;

  if (validReviews.length === 0) {
    return {
      decision: "BLOCKED",
      disagreementSpread: 0,
      medianScore: null,
      waivedAnyFailure: false,
      reasons: ["No non-self review reports available for arbitration"],
    };
  }

  const scores = validReviews.map((r) => Number(r.totalScore || 0)).sort((a, b) => a - b);
  const spread = scores.length > 1 ? Number((scores[scores.length - 1] - scores[0]).toFixed(2)) : 0;
  const median = scores[Math.floor(scores.length / 2)];
  const anyRejected = validReviews.some((r) => r.approved === false);

  // Measure per-dimension disagreement across reviewers
  const dimDisagreement = {};
  const dimKeys = new Set(validReviews.flatMap((r) => Object.keys(r.dimensions || {})));
  for (const key of dimKeys) {
    const vals = validReviews.map((r) => r.dimensions?.[key]?.score).filter((v) => typeof v === "number");
    if (vals.length > 1) {
      dimDisagreement[key] = Number((Math.max(...vals) - Math.min(...vals)).toFixed(2));
    }
  }

  if (mandatoryFailCount > 0) {
    return {
      decision: "REJECTED",
      disagreementSpread: spread,
      dimensionDisagreement: dimDisagreement,
      medianScore: median,
      waivedAnyFailure: false,
      reasons: [`Arbiter blocked approval: ${mandatoryFailCount} mandatory deterministic failure(s) cannot be waived.`],
    };
  }

  const passed = !anyRejected && median >= minScore;
  const hasSameModelOnly = validReviews.every((r) => r.independenceLevel === "CONTEXT_ISOLATED_SAME_MODEL");

  return {
    decision: passed ? (hasSameModelOnly ? "ACCEPTED_WITH_LIMITATIONS" : "ACCEPTED") : "REJECTED",
    disagreementSpread: spread,
    dimensionDisagreement: dimDisagreement,
    medianScore: median,
    waivedAnyFailure: false,
    reasons: passed
      ? [hasSameModelOnly ? "Arbitrated pass under same-model context isolation limitation." : "Arbitrated independent review approval."]
      : [`Arbitrated rejection (median=${median}, minRequired=${minScore}, anyRejected=${anyRejected}).`],
  };
}
