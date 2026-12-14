export function analyzeVisualWeight(boxes = [], viewport = { width: 1440, height: 900 }) {
  const midX = (viewport.width || 1440) / 2;
  const midY = (viewport.height || 900) / 2;
  const quadrants = { topLeft: 0, topRight: 0, bottomLeft: 0, bottomRight: 0 };

  for (const b of boxes) {
    const weight = Math.max(1, (b.width || 0) * (b.height || 0)) * (b.accent ? 1.5 : 1);
    const cx = (b.x || 0) + (b.width || 0) / 2;
    const cy = (b.y || 0) + (b.height || 0) / 2;
    if (cy <= midY) {
      if (cx <= midX) quadrants.topLeft += weight;
      else quadrants.topRight += weight;
    } else if (cx <= midX) {
      quadrants.bottomLeft += weight;
    } else {
      quadrants.bottomRight += weight;
    }
  }

  const vals = Object.values(quadrants);
  const total = vals.reduce((a, b) => a + b, 0) || 1;
  const maxShare = Number((Math.max(...vals) / total).toFixed(4));
  return {
    metric: "visual-weight",
    quadrants,
    maxQuadrantShare: maxShare,
    lopsided: maxShare > 0.72,
    overlays: [],
  };
}
