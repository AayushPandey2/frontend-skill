import { getCompatibility } from "../core/config.mjs";

export function checkSiblingCompatibility(candidate, chosenItems) {
  const compat = getCompatibility();
  const conflicts = [];

  for (const prev of chosenItems) {
    const sharedTheme = prev.paletteSupport?.some((t) => candidate.paletteSupport?.includes(t));
    if (!sharedTheme) {
      conflicts.push(`theme-disjoint:${prev.id}:${candidate.id}`);
    }
    const allowedGeo = compat.geometryCompatibility[prev.geometry] || [prev.geometry];
    if (!allowedGeo.includes(candidate.geometry)) {
      conflicts.push(`geometry-conflict:${prev.id}(${prev.geometry}):${candidate.id}(${candidate.geometry})`);
    }
  }

  const densityMatches = chosenItems.filter((p) => p.density === candidate.density).length;
  const bonus = chosenItems.length ? densityMatches / chosenItems.length : 1;

  return {
    compatible: conflicts.length === 0,
    conflicts,
    coherenceScore: Number((0.75 + bonus * 0.25).toFixed(4)),
  };
}
