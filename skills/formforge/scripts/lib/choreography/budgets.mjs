import { getThresholds, getProfiles } from "../core/config.mjs";

export function evaluateMotionBudget(brief, selectedItems) {
  const thresholds = getThresholds();
  const profiles = getProfiles();
  const profileSpec = profiles.motionProfiles[brief.motionProfile] || profiles.motionProfiles.product;

  const componentFamilies = new Map();
  for (const item of selectedItems.filter((x) => x.category === "components")) {
    const fam = item.family;
    if (!componentFamilies.has(fam)) componentFamilies.set(fam, []);
    componentFamilies.get(fam).push(item);
  }

  let staticFamiliesCount = 0;
  const staticFamilies = [];
  for (const [fam, list] of componentFamilies.entries()) {
    if (list.every((x) => x.motionClass === "static")) {
      staticFamiliesCount += 1;
      staticFamilies.push(fam);
    }
  }

  const webglContexts = selectedItems.reduce((sum, x) => sum + (x.resourceCost?.webglContexts || 0), 0);
  const maxWebgl = Math.min(
    thresholds.maximumDesktopImmersiveWebGLContexts,
    profileSpec.maxWebglContexts ?? thresholds.maximumDesktopImmersiveWebGLContexts,
  );

  const staticLimitExceeded = profileSpec.enforceStaticFamilyCap
    && staticFamiliesCount > thresholds.maximumStaticEligibleFamiliesExpressive;

  return {
    enforceStaticFamilyCap: profileSpec.enforceStaticFamilyCap,
    staticFamiliesCount,
    staticFamilies,
    maximumStaticAllowed: thresholds.maximumStaticEligibleFamiliesExpressive,
    staticLimitExceeded,
    webglContexts,
    maxWebglAllowed: maxWebgl,
    webglBudgetExceeded: webglContexts > maxWebgl,
    withinBudget: !staticLimitExceeded && webglContexts <= maxWebgl,
  };
}
