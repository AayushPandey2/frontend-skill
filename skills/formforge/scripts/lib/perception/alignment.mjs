export function analyzeAlignment(boxes = []) {
  if (boxes.length === 0) return { metric: "alignment", alignedRatio: 1, columnTracks: [], misaligned: [], overlays: [] };
  const xBucket = (x) => Math.round((x || 0) / 8) * 8;
  const counts = new Map();
  for (const b of boxes) {
    const k = xBucket(b.x);
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  const majorTracks = new Set([...counts.entries()].filter(([, c]) => c >= 2).map(([x]) => x));
  const misaligned = majorTracks.size > 0
    ? boxes.filter((b) => !majorTracks.has(xBucket(b.x)))
    : [];
  return {
    metric: "alignment",
    alignedRatio: Number(((boxes.length - misaligned.length) / boxes.length).toFixed(4)),
    columnTracks: [...majorTracks].sort((a, b) => a - b),
    misalignedCount: misaligned.length,
    overlays: misaligned.map((b) => ({ ...b, label: "x-misaligned" })),
  };
}
