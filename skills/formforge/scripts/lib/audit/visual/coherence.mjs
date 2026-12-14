import { makeFinding } from "../evidence/report.mjs";

export function inspectVisualCoherence(ctx) {
  const conceptsDoc = ctx.concepts;
  const concepts = conceptsDoc?.concepts || [];
  const minConcepts = ctx.thresholds?.minimumExpressiveConcepts;
  const minScore = ctx.thresholds?.minimumFullReviewScore;
  const isExpressive = ctx.brief?.motionProfile === "expressive" || ctx.brief?.motionProfile === "immersive";

  const structuralIssues = [];
  if (!conceptsDoc || concepts.length === 0) {
    structuralIssues.push("Missing concepts.json");
  } else {
    if (isExpressive && concepts.length < minConcepts) {
      structuralIssues.push(`Expressive build requires >= ${minConcepts} concepts (found ${concepts.length})`);
    }
    const layoutSignatures = concepts.map((c) => JSON.stringify(c.sectionFlow || c.layoutStructure || c.grammar || c.id));
    if (new Set(layoutSignatures).size !== layoutSignatures.length) {
      structuralIssues.push("Duplicate concept skeletons detected across generated concepts");
    }
  }

  if (structuralIssues.length > 0) {
    return makeFinding({
      ruleId: "ART-001",
      inspectorId: "visual/coherence",
      status: "FAIL",
      route: ctx.route,
      viewport: ctx.viewport,
      observed: { conceptsCount: concepts.length, structuralIssues },
      expected: "Distinct structural concepts aligned to brief without duplicate skeletons",
      evidencePointer: ctx.evidenceFile,
      evidenceHash: ctx.evidenceHash,
      reproducibleConditions: ctx.conditions,
      correctionHint: "Generate distinct brief-grounded concepts cleanly via formforge select",
    });
  }

  const review = ctx.review;
  const isIndependent = review && review.independenceLevel && !["self", "SELF_REVIEW"].includes(review.independenceLevel);
  if (!review || !isIndependent) {
    const blockedArt1 = makeFinding({
      ruleId: "ART-001",
      inspectorId: "visual/coherence",
      status: "BLOCKED",
      route: ctx.route,
      viewport: ctx.viewport,
      observed: {
        conceptsCount: concepts.length,
        reviewStatus: review ? `non_independent_${review.independenceLevel}` : "missing_review",
      },
      expected: `Independent visual coherence review >= ${minScore} approving art direction`,
      evidencePointer: ctx.evidenceFile,
      evidenceHash: ctx.evidenceHash,
      reproducibleConditions: ctx.conditions,
      correctionHint: "Run formforge review request and ingest an independent visual review report",
    });
    if (!isExpressive) return [blockedArt1];
    return [blockedArt1, makeFinding({ ...blockedArt1, ruleId: "ART-002", expected: `Independent motif review >= ${minScore}` })];
  }

  const pass = review.approved === true && Number(review.totalScore || 0) >= minScore;
  const art001 = makeFinding({
    ruleId: "ART-001",
    inspectorId: "visual/coherence",
    status: pass ? "PASS" : "FAIL",
    route: ctx.route,
    viewport: ctx.viewport,
    observed: {
      conceptsCount: concepts.length,
      reviewScore: review.totalScore,
      independenceLevel: review.independenceLevel,
      approved: review.approved,
    },
    expected: `Independent visual coherence review >= ${minScore} approving art direction`,
    evidencePointer: ctx.evidenceFile,
    evidenceHash: ctx.evidenceHash,
    reproducibleConditions: ctx.conditions,
    correctionHint: "Address art direction feedback and re-submit for independent review",
  });

  if (!isExpressive) return [art001];
  const art002 = makeFinding({
    ...art001,
    ruleId: "ART-002",
    expected: `Independent expressive motif and signature interaction alignment review >= ${minScore}`,
  });
  return [art001, art002];
}
