import { sha256 } from "../../core/hash.mjs";
import { makeFinding } from "../evidence/report.mjs";

export function computeStructuralFingerprint(ctx) {
  const ir = ctx.ir || {};
  const snap = ctx.snapshot || {};
  const sections = (ir.nodes || []).filter((n) => n.role === "section").map((n) => n.region);
  const signature = {
    domain: ctx.brief?.domain || "unknown",
    archetype: ctx.brief?.experienceArchetype || "unknown",
    sectionCount: sections.length,
    sections,
    headingCount: (snap.headings || []).length,
    controlCount: (snap.controls || []).length,
    backgroundId: ctx.backgroundPlan?.selectedId || "none",
    palette: ctx.tokens?.dtcg?.color?.background?.$value || null,
    fontBody: snap.bodyFont || null,
  };
  return {
    hash: sha256(signature),
    signature,
  };
}

export function inspectQualityOriginality(ctx) {
  const fingerprint = computeStructuralFingerprint(ctx);
  const minScore = ctx.thresholds?.minimumFullReviewScore;
  const cohortHashes = ctx.cohortFingerprints || [];

  if (cohortHashes.includes(fingerprint.hash) && !ctx.allowSharedDesignSystem) {
    return makeFinding({
      ruleId: "ORI-001",
      inspectorId: "quality/originality",
      status: "FAIL",
      route: ctx.route,
      viewport: ctx.viewport,
      observed: { fingerprint, reason: "Cloned structural cohort fingerprint detected" },
      expected: "Distinct brief-specific structural fingerprint verified by independent review",
      evidencePointer: ctx.evidenceFile,
      evidenceHash: ctx.evidenceHash,
      reproducibleConditions: ctx.conditions,
      correctionHint: "Differentiate layout skeleton, motif, and visual treatment for this brief",
    });
  }

  const review = ctx.review;
  const isIndependent = review && review.independenceLevel && !["self", "SELF_REVIEW"].includes(review.independenceLevel);
  if (!review || !isIndependent) {
    return makeFinding({
      ruleId: "ORI-001",
      inspectorId: "quality/originality",
      status: "BLOCKED",
      route: ctx.route,
      viewport: ctx.viewport,
      observed: {
        fingerprint,
        reviewStatus: review ? `non_independent_${review.independenceLevel}` : "missing_review",
      },
      expected: `Independent originality review score >= ${minScore} confirming non-generic solution`,
      evidencePointer: ctx.evidenceFile,
      evidenceHash: ctx.evidenceHash,
      reproducibleConditions: ctx.conditions,
      correctionHint: "Submit rendered packet for independent aesthetic review before final release acceptance",
    });
  }

  const oriScore = review.dimensions?.originality?.score ?? review.scores?.originality ?? review.totalScore;
  const pass = review.approved === true && Number(review.totalScore || 0) >= minScore && Number(oriScore || 0) > 0;
  return makeFinding({
    ruleId: "ORI-001",
    inspectorId: "quality/originality",
    status: pass ? "PASS" : "FAIL",
    route: ctx.route,
    viewport: ctx.viewport,
    observed: {
      fingerprint,
      reviewScore: review.totalScore,
      originalityScore: oriScore,
      independenceLevel: review.independenceLevel,
    },
    expected: `Independent originality review approved with score >= ${minScore}`,
    evidencePointer: ctx.evidenceFile,
    evidenceHash: ctx.evidenceHash,
    reproducibleConditions: ctx.conditions,
    correctionHint: "Improve brief-specific originality and resubmit for review",
  });
}
