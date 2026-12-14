import { getThresholds } from "../core/config.mjs";

export function buildGeometryTokens(dna) {
  const thresholds = getThresholds();
  const minR = thresholds.minimumApplicableRadiusPx;
  const pinMin = Number(dna?.userPins?.minimumApplicableRadiusPx ?? minR);
  const control = Math.max(minR, pinMin, dna?.traits?.technicality >= 0.7 ? 6 : 8);
  const card = Math.max(control + 2, 12);

  return {
    radiusControl: { $type: "dimension", $value: `${control}px`, numericPx: control },
    radiusCard: { $type: "dimension", $value: `${card}px`, numericPx: card },
    radiusDialog: { $type: "dimension", $value: `${card + 2}px`, numericPx: card + 2 },
  };
}
