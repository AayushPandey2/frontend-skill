export function analyzeHierarchy({ h1Px = 40, h2Px = 24, bodyPx = 16 } = {}) {
  const h1Ratio = Number((h1Px / Math.max(1, bodyPx)).toFixed(2));
  const h2Ratio = Number((h2Px / Math.max(1, bodyPx)).toFixed(2));
  const monotonic = h1Px > h2Px && h2Px > bodyPx;
  return {
    metric: "hierarchy",
    h1Ratio,
    h2Ratio,
    monotonic,
    clearContrast: monotonic && h1Ratio >= 1.75 && h2Ratio >= 1.2,
  };
}
