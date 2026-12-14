export function computeFingerprintSimilarity(fpA, fpB) {
  const a = fpA?.features || fpA || {};
  const b = fpB?.features || fpB || {};
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => k !== "domain");
  if (keys.length === 0) return { similarity: 0, sharedAxes: [], distinctAxes: [] };

  const sharedAxes = [];
  const distinctAxes = [];
  for (const k of keys) {
    if (a[k] === b[k]) sharedAxes.push(k);
    else distinctAxes.push(k);
  }
  return {
    similarity: Number((sharedAxes.length / keys.length).toFixed(4)),
    sharedAxes,
    distinctAxes,
  };
}
