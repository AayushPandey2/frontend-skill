export function analyzeDensity(boxes = [], viewport = { width: 1440, height: 900 }) {
  const viewArea = Math.max(1, (viewport.width || 1440) * (viewport.height || 900));
  const coveredArea = boxes.reduce((sum, b) => sum + Math.max(0, b.width || 0) * Math.max(0, b.height || 0), 0);
  const ratio = Number(Math.min(1, coveredArea / viewArea).toFixed(4));
  const crowded = ratio > 0.78 || boxes.filter((b) => (b.y || 0) < (viewport.height || 900)).length > 24;
  return {
    metric: "density",
    coverageRatio: ratio,
    boxCount: boxes.length,
    crowded,
    overlays: crowded ? boxes.slice(0, 6).map((b) => ({ ...b, label: "dense-cluster" })) : [],
  };
}
