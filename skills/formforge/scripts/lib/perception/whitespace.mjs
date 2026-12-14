export function analyzeWhitespace(boxes = [], viewport = { width: 1440, height: 900 }) {
  const viewArea = Math.max(1, (viewport.width || 1440) * (viewport.height || 900));
  const occupied = boxes
    .filter((b) => (b.y || 0) < (viewport.height || 900))
    .reduce((sum, b) => sum + Math.max(0, b.width || 0) * Math.max(0, b.height || 0), 0);
  const whitespaceRatio = Number(Math.max(0, Math.min(1, 1 - occupied / viewArea)).toFixed(4));
  const sorted = [...boxes].sort((a, b) => (a.y || 0) - (b.y || 0));
  const gaps = [];
  for (let i = 1; i < sorted.length; i++) {
    const prevBottom = (sorted[i - 1].y || 0) + (sorted[i - 1].height || 0);
    const gap = Math.round((sorted[i].y || 0) - prevBottom);
    if (gap >= 0) gaps.push(gap);
  }
  return {
    metric: "whitespace",
    whitespaceRatio,
    starved: whitespaceRatio < 0.2,
    sectionGapsPx: gaps,
    overlays: whitespaceRatio < 0.2 ? boxes.slice(0, 4).map((b) => ({ ...b, label: "tight-spacing" })) : [],
  };
}
