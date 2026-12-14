import { getPromotionPolicy } from "../core/config.mjs";

export function evaluateCatalogPromotion(candidate = {}, evidence = {}) {
  const policy = getPromotionPolicy().catalogPromotion;
  const reasons = [];

  if (!policy.requiredStatuses.includes(candidate.validationStatus)) {
    reasons.push(`Status '${candidate.validationStatus}' is not promotable (expected ${policy.requiredStatuses.join("|")})`);
  }
  if (policy.requireValidLicense && (!candidate.provenance?.license || /unknown|proprietary/i.test(candidate.provenance.license))) {
    reasons.push("Missing or non-permissive redistribution license");
  }
  if (policy.requireContentHashMatch && !evidence.hashVerified) {
    reasons.push("Content SHA-256 hash verification missing");
  }
  if (policy.requireDeterministicTests && !evidence.deterministicTestsPassed) {
    reasons.push("Deterministic catalog unit/schema tests did not pass");
  }
  if (policy.requireBrowserDemoPass && !evidence.browserDemoPassed) {
    reasons.push("Browser demo render and interaction checks did not pass");
  }
  if (policy.requireIndependentReviewWhenAesthetic && evidence.isAestheticChange && !evidence.independentReviewApproved) {
    reasons.push("Aesthetic candidate requires independent review approval");
  }
  const distinctBriefs = Number(evidence.distinctBriefCount || 0);
  if (distinctBriefs < policy.minimumDistinctBriefEvidence) {
    reasons.push(`Requires evidence from >= ${policy.minimumDistinctBriefEvidence} distinct briefs (got ${distinctBriefs})`);
  }
  if (!policy.allowHoldoutTuning && evidence.usedHoldoutData) {
    reasons.push("Holdout tuning/leakage is strictly prohibited");
  }

  return {
    approved: reasons.length === 0,
    targetStatus: reasons.length === 0 ? policy.targetStatus : "quarantined",
    reasons,
  };
}

export function evaluateSkillPromotion(proposal = {}) {
  const policy = getPromotionPolicy().skillPromotion;
  const reasons = [];

  if (policy.requireZeroMandatoryFailures && Number(proposal.mandatoryFailures || 0) > 0) {
    reasons.push("Mandatory rule failures present");
  }
  if (policy.requireZeroRegressions && Number(proposal.regressions || 0) > 0) {
    reasons.push("Regressions detected relative to verified baseline");
  }
  if (policy.requireAblationOrPairedEvidence && !proposal.pairedOrAblationVerified) {
    reasons.push("Requires controlled ablation or paired benchmark evidence");
  }
  if (!policy.allowThresholdWeakening && proposal.weakensThresholdsOrAssertions) {
    reasons.push("Lowering policy thresholds or relaxing test assertions is forbidden");
  }
  if (proposal.usedHoldoutData) {
    reasons.push("Skill tuning from sealed/holdout data is forbidden");
  }

  return {
    approved: reasons.length === 0,
    decision: reasons.length === 0 ? "PROMOTE" : "REVERT",
    reasons,
  };
}

export function createRetirementProposal({ assetId, replacementId = null, reason = "", migrationNotes = "" } = {}) {
  const blockers = [];
  if (!assetId) blockers.push("Missing assetId");
  if (!replacementId) blockers.push("Retiring a working asset requires a verified replacementId");
  if (!reason || reason.trim().length < 5) blockers.push("Retirement requires an explicit defect/consolidation reason");
  if (!migrationNotes || migrationNotes.trim().length < 5) blockers.push("Retirement requires migrationNotes and reference mapping");

  return {
    valid: blockers.length === 0,
    status: blockers.length === 0 ? "retired" : "BLOCKED",
    assetId,
    replacementId,
    reason,
    migrationNotes,
    blockers,
  };
}
