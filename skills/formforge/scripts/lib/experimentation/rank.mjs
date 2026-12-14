import { sha256 } from "../core/hash.mjs";

export function isPrototypeHealthy(proto) {
  if (!proto) return false;
  if ((proto.pageErrors || []).length > 0) return false;
  for (const vpObs of Object.values(proto.viewportObs || {})) {
    if (vpObs.overflow > 0) return false;
    if (vpObs.mainCount !== 1) return false;
    if (vpObs.surfaceFails > 0) return false;
  }
  return true;
}

export function rankPrototypes(prototypeResults = []) {
  const healthy = [];
  const disqualified = [];

  for (const proto of prototypeResults) {
    if (isPrototypeHealthy(proto)) {
      healthy.push(proto);
    } else {
      disqualified.push({
        conceptId: proto.conceptId,
        reasons: [
          ...(proto.pageErrors?.length ? ["runtime-page-errors"] : []),
          ...(Object.values(proto.viewportObs || {}).some((v) => v.overflow > 0) ? ["horizontal-overflow"] : []),
          ...(Object.values(proto.viewportObs || {}).some((v) => v.surfaceFails > 0) ? ["geometry-violation"] : []),
        ],
      });
    }
  }

  const ranked = [...healthy].sort((a, b) => (b.selectionScore || 0) - (a.selectionScore || 0));

  // Build blinded pairwise comparison packets (strip conceptId & builder selectionScore)
  const blindedCandidates = ranked.map((p, idx) => ({
    blindId: `cand-${String.fromCharCode(65 + idx)}`,
    hashKey: sha256(p.conceptId).slice(0, 8),
    layoutSkeleton: p.layoutSkeleton,
    screenshots: p.screenshots.map((s) => ({ viewport: s.viewport, path: s.path, sha256: s.sha256 })),
    metricsSummary: {
      headingsCount: p.viewportObs?.["1440"]?.headingsCount ?? 0,
      backgroundsCount: p.viewportObs?.["1440"]?.backgroundsCount ?? 0,
      overflowFreeAllWidths: true,
    },
  }));

  const pairwisePackets = [];
  for (let i = 0; i < blindedCandidates.length; i++) {
    for (let j = i + 1; j < blindedCandidates.length; j++) {
      pairwisePackets.push({
        pairId: `${blindedCandidates[i].blindId}-vs-${blindedCandidates[j].blindId}`,
        candidateA: blindedCandidates[i],
        candidateB: blindedCandidates[j],
        allowTie: true,
        allowUncertainty: true,
      });
    }
  }

  return {
    healthyCount: ranked.length,
    disqualifiedCount: disqualified.length,
    ranked,
    disqualified,
    blindedCandidates,
    pairwisePackets,
  };
}
