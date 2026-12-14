/**
 * Heuristic visual salience proxy using DOM geometry, above-the-fold position, and accent weight.
 * Explicitly labeled as heuristic proxy (not empirical human eye-tracking).
 */
export function analyzeAttentionHeuristic(boxes = [], viewport = { width: 1440, height: 900 }) {
  const foldY = viewport.height || 900;
  const scored = boxes
    .map((b) => {
      const area = Math.max(1, (b.width || 0) * (b.height || 0));
      const inFold = (b.y || 0) < foldY ? 1.5 : 0.6;
      const accentBoost = b.accent ? 1.8 : 1;
      const headingBoost = b.isHeading ? 1.6 : 1;
      const salience = Number((Math.sqrt(area) * inFold * accentBoost * headingBoost).toFixed(2));
      return { ...b, salience };
    })
    .sort((a, b) => b.salience - a.salience);

  return {
    metric: "attention",
    method: "heuristic-salience-proxy",
    isEyeTracking: false,
    focalRank: scored.slice(0, 5),
    overlays: scored.slice(0, 3).map((b, i) => ({
      x: b.x,
      y: b.y,
      width: b.width,
      height: b.height,
      label: `focal-#${i + 1}`,
    })),
  };
}
