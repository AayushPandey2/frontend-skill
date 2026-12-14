import { getPromotionPolicy } from "../core/config.mjs";

export function evaluateGenomePromotion(candidate, evidence = {}) {
  const policy = getPromotionPolicy().catalogPromotion;
  const blockers = [];
  if (policy.requireValidLicense && !["MIT", "ISC", "Apache-2.0", "CC0-1.0"].includes(evidence.license)) {
    blockers.push("Unverified or incompatible license");
  }
  if (policy.requireDeterministicTests && !evidence.testsPassed) {
    blockers.push("Deterministic component tests have not passed");
  }
  if (policy.requireBrowserDemoPass && !evidence.browserVerified) {
    blockers.push("Browser demo verification missing");
  }
  if ((evidence.distinctBriefCount || 0) < policy.minimumDistinctBriefEvidence) {
    blockers.push(`Requires evidence across >= ${policy.minimumDistinctBriefEvidence} distinct briefs`);
  }
  return {
    eligibleForPromotion: blockers.length === 0,
    targetStatus: blockers.length === 0 ? policy.targetStatus : "quarantined",
    blockers,
  };
}
