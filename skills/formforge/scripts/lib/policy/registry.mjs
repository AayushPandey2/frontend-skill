import { getRules } from "../core/config.mjs";
import { validationFailure } from "../core/errors.mjs";

/**
 * Closed registry of safe, pure applicability predicates.
 * No dynamic code execution or eval from JSON.
 */
export const APPLICABILITY_PREDICATES = Object.freeze({
  always: () => true,
  isNewBuild: (ctx) => ["build", "redesign"].includes(ctx.workflow || "build"),
  isExpressiveBuild: (ctx) => ["expressive", "immersive"].includes(ctx.motionProfile),
  isCatalogOrExpressive: (ctx) => Boolean(ctx.isCatalogCheck) || ["expressive", "immersive"].includes(ctx.motionProfile),
  hasRenderedDom: (ctx) => Boolean(ctx.hasRenderedDom),
  hasSelectionPlan: (ctx) => Boolean(ctx.hasSelectionPlan),
  hasInventory: (ctx) => Boolean(ctx.hasInventory),
  hasControls: (ctx) => Number(ctx.controlCount || 0) > 0,
  hasSurfaces: (ctx) => Number(ctx.surfaceCount || 0) > 0,
  hasMotionInstances: (ctx) => Number(ctx.motionInstanceCount || 0) > 0,
  hasScenes: (ctx) => Number(ctx.sceneCount || 0) > 0,
  hasBackgroundPlan: (ctx) => Boolean(ctx.hasBackgroundPlan),
  hasEffects: (ctx) => Number(ctx.canvasCount || 0) > 0 || Number(ctx.effectCount || 0) > 0,
  hasMediaOrIconsOrDiagrams: (ctx) =>
    Number(ctx.imageCount || 0) > 0 || Number(ctx.iconCount || 0) > 0 || Number(ctx.diagramCount || 0) > 0,
  hasRequiredTasks: (ctx) => Boolean(ctx.hasRequiredTasks),
  hasAuditRun: (ctx) => Boolean(ctx.hasAuditRun),
  isSkillImprovementOrBenchmark: (ctx) => Boolean(ctx.isSkillImprovement || ctx.isBenchmark),
});

export function loadRuleRegistry() {
  const bundle = getRules();
  const byId = new Map();
  const legacyToV5 = new Map();

  for (const rule of bundle.rules) {
    if (byId.has(rule.id)) {
      throw validationFailure(`Duplicate rule ID in rules.json: ${rule.id}`);
    }
    if (!Object.hasOwn(APPLICABILITY_PREDICATES, rule.applicabilityPredicate)) {
      throw validationFailure(`Unknown applicabilityPredicate '${rule.applicabilityPredicate}' on rule '${rule.id}'`);
    }
    byId.set(rule.id, rule);
    for (const leg of rule.legacyIds || []) {
      legacyToV5.set(leg, rule.id);
    }
  }
  return { bundle, byId, legacyToV5 };
}
