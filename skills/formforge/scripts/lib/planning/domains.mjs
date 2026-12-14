import { getProfiles, getRouting } from "../core/config.mjs";

export function classifyDomainProfile(text) {
  const profiles = getProfiles();
  const matched = [];
  for (const [id, spec] of Object.entries(profiles.domains)) {
    if (spec.keywords.some((kw) => new RegExp(kw, "i").test(text))) {
      matched.push(id);
    }
  }
  const primary = matched[0] || "general-service";
  const spec = profiles.domains[primary];
  return {
    primary,
    secondary: matched.slice(1),
    profile: spec,
  };
}

export function classifyExperienceArchetype(text, domainInfo) {
  const routing = getRouting();
  let bestId = domainInfo.profile?.defaultArchetype || "marketing";
  let bestScore = 0;

  for (const [id, rm] of Object.entries(routing.roadmaps)) {
    let score = 0;
    for (const kw of rm.keywords) {
      if (new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text)) {
        score += 2;
      }
    }
    if (domainInfo.profile?.defaultArchetype === id) score += 1.5;
    if (score > bestScore) {
      bestScore = score;
      bestId = id;
    }
  }
  return bestId;
}
