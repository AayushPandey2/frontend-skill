import { computeFingerprintSimilarity } from "./similarity.mjs";

export function evaluateCohortDiversity(fingerprints = [], { maxAllowedSimilarity = 0.85 } = {}) {
  if (fingerprints.length < 2) {
    return { cohortSize: fingerprints.length, maxSimilarity: 0, meanSimilarity: 0, collapsedPairs: [], diverse: true };
  }
  const pairs = [];
  for (let i = 0; i < fingerprints.length; i++) {
    for (let j = i + 1; j < fingerprints.length; j++) {
      const sim = computeFingerprintSimilarity(fingerprints[i], fingerprints[j]);
      pairs.push({ i, j, similarity: sim.similarity, sharedAxes: sim.sharedAxes });
    }
  }
  const maxSimilarity = Math.max(...pairs.map((p) => p.similarity));
  const meanSimilarity = Number((pairs.reduce((s, p) => s + p.similarity, 0) / pairs.length).toFixed(4));
  const collapsedPairs = pairs.filter((p) => p.similarity > maxAllowedSimilarity);
  return {
    cohortSize: fingerprints.length,
    maxSimilarity,
    meanSimilarity,
    collapsedPairs,
    diverse: collapsedPairs.length === 0,
  };
}
