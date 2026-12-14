import path from "node:path";
import { POLICY_ROOT } from "./paths.mjs";
import { readJson } from "./io.mjs";
import { sha256 } from "./hash.mjs";

const cache = new Map();

function loadPolicyFile(name) {
  if (!cache.has(name)) {
    const full = path.join(POLICY_ROOT, name);
    cache.set(name, Object.freeze(readJson(full)));
  }
  return cache.get(name);
}

export function clearPolicyCache() {
  cache.clear();
}

export const getThresholds = () => loadPolicyFile("thresholds.json");
export const getRules = () => loadPolicyFile("rules.json");
export const getProfiles = () => loadPolicyFile("profiles.json");
export const getRouting = () => loadPolicyFile("routing.json");
export const getCapabilities = () => loadPolicyFile("capabilities.json");
export const getCompatibility = () => loadPolicyFile("compatibility.json");
export const getRubric = () => loadPolicyFile("rubric.json");
export const getPromotionPolicy = () => loadPolicyFile("promotion.json");

export function getPolicyBundleDigest() {
  return sha256({
    thresholds: getThresholds(),
    rules: getRules(),
    profiles: getProfiles(),
    routing: getRouting(),
    capabilities: getCapabilities(),
    compatibility: getCompatibility(),
    rubric: getRubric(),
    promotion: getPromotionPolicy(),
  });
}
