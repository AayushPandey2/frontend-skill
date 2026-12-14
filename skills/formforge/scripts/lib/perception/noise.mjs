export function analyzeVisualNoise({ distinctColors = 4, distinctFonts = 2, badgeCount = 0 } = {}) {
  const noisyColors = distinctColors > 8;
  const noisyFonts = distinctFonts > 3;
  const noisyBadges = badgeCount > 6;
  return {
    metric: "visual-noise",
    distinctColors,
    distinctFonts,
    badgeCount,
    noisy: noisyColors || noisyFonts || noisyBadges,
    flags: [
      ...(noisyColors ? ["excessive-palette-colors"] : []),
      ...(noisyFonts ? ["excessive-font-families"] : []),
      ...(noisyBadges ? ["badge-clutter"] : []),
    ],
  };
}
