import { getProfiles } from "../core/config.mjs";

export function getNormalizedWeights(motionProfile) {
  const profiles = getProfiles();
  const raw = profiles.motionProfiles[motionProfile]?.weights || profiles.defaultWeights;
  const total = Object.values(raw).reduce((a, b) => a + b, 0);
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    out[k] = Number((v / total).toFixed(6));
  }
  return out;
}

export function scoreCandidate(item, brief, dna, context = {}) {
  const weights = getNormalizedWeights(brief.motionProfile);
  const textBlob = `${brief.rawBrief} ${brief.primaryUserTask}`.toLowerCase();
  const intentHits = (item.intentTags || []).filter((t) => textBlob.includes(t.toLowerCase())).length;
  const domainMatch = item.domainTags?.includes(brief.domain) ? 1 : item.domainTags?.includes("*") ? 0.72 : 0.25;

  const dnaDensityTarget = dna.traits.density >= 0.7 ? "compact" : dna.traits.density <= 0.35 ? "spacious" : "balanced";
  let densityFit;
  if (item.density === dnaDensityTarget) {
    densityFit = dnaDensityTarget === "balanced" ? 0.85 : 1.0;
  } else if (item.density === "balanced") {
    densityFit = 0.85;
  } else if (dnaDensityTarget === "balanced") {
    densityFit = 0.78;
  } else {
    densityFit = 0.55;
  }

  const styleList = Array.isArray(item.styleDescriptors)
    ? item.styleDescriptors
    : item.styleDescriptors && typeof item.styleDescriptors === "object"
      ? Object.values(item.styleDescriptors)
      : [];
  const intentList = Array.isArray(item.intentTags) ? item.intentTags : [];
  const itemDescriptors = [
    ...styleList,
    ...intentList,
    item.summary || "",
    item.id || "",
  ]
    .join(" ")
    .toLowerCase();

  const dnaTokens = [
    dna.visualThesis,
    dna.compositionGrammar,
    dna.motionPersonality,
    dna.tone,
    dna.motif?.primary,
    dna.motif?.secondary,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4);
  const dnaHits = dnaTokens.filter((tok) => itemDescriptors.includes(tok)).length;
  const motifStyleFit = Math.min(1, dnaHits / 4);

  let traitCharacterFit = 0.5;
  if ((dna.traits.technicality || 0) >= 0.7 && /tech|grid|mono|telemetry|code|minimal|wire|cli|dark|graphite|dot|matrix|dashboard|grotesk|tabular|split|scroll/.test(itemDescriptors)) {
    traitCharacterFit += 0.3;
  }
  if ((dna.traits.editorialCharacter || 0) >= 0.7 && /editorial|serif|gallery|monograph|magazine|swiss|asymmetric|quiet|grain|warm/.test(itemDescriptors)) {
    traitCharacterFit += 0.3;
  }
  if ((dna.traits.warmth || 0) >= 0.65 && /warm|tactile|cream|craft|organic|soft|pill|gentle|botanical/.test(itemDescriptors)) {
    traitCharacterFit += 0.3;
  }
  if ((dna.traits.formality || 0) >= 0.7 && /enterprise|finance|ledger|structured|clean|catalog|table|tab|boxed|classic|graphite|grotesk/.test(itemDescriptors)) {
    traitCharacterFit += 0.2;
  }
  traitCharacterFit = Math.min(1, traitCharacterFit);

  const recommendedBonus = context.recommendedIds?.has(item.id) ? 0.25 : 0;
  const visualDnaFit = Math.min(1, 0.25 + densityFit * 0.20 + traitCharacterFit * 0.25 + motifStyleFit * 0.15 + recommendedBonus);

  const taskFit = Math.min(1, domainMatch * 0.65 + (intentHits > 0 ? 0.35 : 0.15));
  const siblingCompatibility = context.siblingCompat ?? 0.85;

  const stateCompleteness = item.category === "components"
    ? Math.min(1, (item.requiredStates?.length || 0) / 4)
    : 0.85;

  // Conservative scoring when observedQuality browser verification has not run yet
  const verifiedFactor = item.observedQuality?.browserVerified ? 1 : 0.72;
  const accessibility = item.accessibilityContract?.keyboard && item.accessibilityContract?.reducedMotion
    ? Number((0.9 * verifiedFactor + 0.1).toFixed(4))
    : 0.35;

  const responsiveSuitability = item.responsiveConstraints?.mobileSafe ? 0.92 : 0.4;

  const wantsMotion = ["expressive", "immersive"].includes(brief.motionProfile);
  const isStatic = item.motionClass === "static";
  const motion = wantsMotion ? (isStatic ? 0.45 : 0.95) : (isStatic ? 0.92 : 0.75);

  const bytes = item.resourceCost?.bytes || 500;
  const performance = Number((1 / (1 + bytes / 25000)).toFixed(4));

  const penalty = context.historyPenalty || 0;
  const originalityContribution = Math.max(0.1, Number((0.85 - penalty).toFixed(4)));

  const scoreVector = {
    domainTaskFit: Number(taskFit.toFixed(4)),
    visualDnaFit: Number(visualDnaFit.toFixed(4)),
    siblingCompatibility: Number(siblingCompatibility.toFixed(4)),
    stateCompleteness: Number(stateCompleteness.toFixed(4)),
    accessibility: Number(accessibility.toFixed(4)),
    responsiveSuitability: Number(responsiveSuitability.toFixed(4)),
    motion: Number(motion.toFixed(4)),
    performance: Number(performance.toFixed(4)),
    originalityContribution: Number(originalityContribution.toFixed(4)),
  };

  let weightedScore = 0;
  for (const [k, w] of Object.entries(weights)) {
    weightedScore += w * (scoreVector[k] ?? 0);
  }

  return {
    scoreVector,
    weights,
    weightedScore: Number(weightedScore.toFixed(6)),
    confidence: item.observedQuality?.browserVerified ? 0.9 : 0.62,
  };
}
