/**
 * Optional deterministic MAP-Elites 2D quality-diversity archive for design exploration.
 */
export function createQualityDiversityArchive({ seed = "ff-qd", bins = 4 } = {}) {
  const cells = new Map();

  const binOf = (v) => {
    const clamped = Math.max(0, Math.min(0.999999, Number(v || 0)));
    return Math.floor(clamped * bins);
  };

  return {
    seed,
    bins,
    insert(candidate) {
      const b1 = binOf(candidate.densityDescriptor);
      const b2 = binOf(candidate.expressivenessDescriptor);
      const key = `${b1}:${b2}`;
      const existing = cells.get(key);
      if (!existing || candidate.fitness > existing.fitness) {
        cells.set(key, { ...candidate, niche: key });
        return { inserted: true, niche: key, replaced: Boolean(existing) };
      }
      return { inserted: false, niche: key, replaced: false };
    },
    entries() {
      return [...cells.values()].sort((a, b) => b.fitness - a.fitness);
    },
    coverage() {
      return Number((cells.size / (bins * bins)).toFixed(4));
    },
  };
}
