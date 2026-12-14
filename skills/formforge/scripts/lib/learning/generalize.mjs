import { getPromotionPolicy } from "../core/config.mjs";

export function evaluateGeneralization(briefRuns = []) {
  const minBriefs = getPromotionPolicy().catalogPromotion.minimumDistinctBriefEvidence;
  const distinctBriefs = new Set(briefRuns.map((r) => r.briefId));
  const distinctDomains = new Set(briefRuns.map((r) => r.domain).filter(Boolean));
  const anyRegression = briefRuns.some((r) => r.outcome === "REGRESSED" || Number(r.mandatoryFailures || 0) > 0);
  const improvedCount = briefRuns.filter((r) => r.outcome === "IMPROVED").length;

  const generalizes =
    distinctBriefs.size >= minBriefs &&
    distinctDomains.size >= minBriefs &&
    improvedCount >= minBriefs &&
    !anyRegression;

  return {
    distinctBriefCount: distinctBriefs.size,
    distinctDomainCount: distinctDomains.size,
    improvedCount,
    anyRegression,
    classification: generalizes ? "GENERALIZABLE_SKILL_RULE" : "PROJECT_LOCAL_ONLY",
    generalizes,
    reason: generalizes
      ? `Validated across ${distinctBriefs.size} briefs and ${distinctDomains.size} domains with zero regressions.`
      : `Insufficient cross-domain evidence or regression detected (briefs=${distinctBriefs.size}, domains=${distinctDomains.size}, improved=${improvedCount}, regression=${anyRegression}).`,
  };
}
