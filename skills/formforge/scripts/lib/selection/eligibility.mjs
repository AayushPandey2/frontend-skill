import { getCapabilities, getProfiles } from "../core/config.mjs";

const ALLOWED_LICENSES = new Set(["MIT", "ISC", "CC0-1.0", "Apache-2.0", "BSD-3-Clause", "OFL-1.1"]);

export function checkCandidateEligibility(item, brief, dna, opts = {}) {
  const reasons = [];
  const profiles = getProfiles();
  const domainSpec = profiles.domains[brief.domain] || profiles.domains["general-service"];
  const motionSpec = profiles.motionProfiles[brief.motionProfile] || profiles.motionProfiles.product;

  if (item.validationStatus !== "accepted") {
    reasons.push(`status:${item.validationStatus}`);
  }
  if (!ALLOWED_LICENSES.has(item.provenance?.license)) {
    reasons.push(`license:${item.provenance?.license || "missing"}`);
  }
  const adapter = brief.stack || "vanilla";
  const caps = getCapabilities().adapters;
  const portableFallback = ["next", "vue", "svelte", "astro"].includes(adapter) ? "vanilla" : adapter;
  if (!caps[adapter] || caps[adapter].status !== "supported") {
    reasons.push(`unsupported-adapter:${adapter}`);
  } else if (!item.frameworkSupport?.includes(adapter) && !item.frameworkSupport?.includes(portableFallback)) {
    reasons.push(`unsupported-adapter:${adapter}`);
  }
  const themePin = brief.userPins?.theme;
  if (themePin && !item.paletteSupport?.includes(themePin)) {
    reasons.push(`theme-mismatch:${themePin}`);
  }
  const reqStates = opts.requiredStates || [];
  if (reqStates.length && item.category === "components") {
    const missingStates = reqStates.filter((s) => !item.requiredStates?.includes(s) && !item.optionalStates?.includes(s));
    if (missingStates.length) {
      reasons.push(`missing-states:${missingStates.join(",")}`);
    }
  }
  if (item.category === "components" && !item.accessibilityContract?.keyboard) {
    reasons.push("inaccessible-keyboard");
  }
  if (item.motionClass && item.motionClass !== "static" && !item.accessibilityContract?.reducedMotion) {
    reasons.push("missing-reduced-motion-fallback");
  }
  if (brief.motionProfile === "quiet" && item.motionClass === "ambient") {
    reasons.push("quiet-profile-disallows-ambient");
  }
  if (Array.isArray(brief.userPins?.excludeIds) && brief.userPins.excludeIds.includes(item.id)) {
    reasons.push("explicitly-excluded");
  }
  const maxWebgl = motionSpec.maxWebglContexts ?? 1;
  if ((item.resourceCost?.webglContexts || 0) > maxWebgl) {
    reasons.push("webgl-budget-exceeded");
  }
  const maxBytes = brief.userPins?.maxBytes || domainSpec.performanceMaxBytes || 2000000;
  if ((item.resourceCost?.bytes || 0) > maxBytes) {
    reasons.push("byte-budget-exceeded");
  }

  return {
    eligible: reasons.length === 0,
    reasons,
  };
}
