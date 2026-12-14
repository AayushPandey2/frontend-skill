import { badArgs } from "../core/errors.mjs";

export function buildReferenceInfluenceMap(decompositions, targetRegions) {
  if (!Array.isArray(decompositions) || decompositions.length === 0) {
    throw badArgs("Synthesis requires at least one reference decomposition");
  }
  const uniqueSources = new Set(decompositions.map((d) => d.sourceId));
  const mappings = targetRegions.map((region, idx) => {
    const src = decompositions[idx % decompositions.length];
    return {
      regionId: region.id || region,
      sourceId: src.sourceId,
      adoptedPrinciple: src.transferablePrinciples?.[0] || src.hierarchy,
      excludedElements: src.doNotCopy || [],
    };
  });

  return {
    schemaVersion: "5.0.0",
    sourceCount: uniqueSources.size,
    singleSourceTraceRisk: uniqueSources.size === 1 && targetRegions.length > 2,
    mappings,
  };
}
