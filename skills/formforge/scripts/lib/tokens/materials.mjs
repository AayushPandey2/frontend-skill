export function buildMaterialTokens(dna) {
  const elevated = (dna?.traits?.depth ?? 0.4) >= 0.5;
  return {
    shadowSurface: {
      $type: "shadow",
      $value: elevated ? "0 12px 32px rgba(15, 23, 42, 0.12)" : "0 2px 8px rgba(15, 23, 42, 0.06)",
    },
    surfaceFilter: {
      $type: "string",
      $value: elevated ? "none" : "none",
    },
    motionDuration: {
      $type: "duration",
      $value: (dna?.traits?.motionEnergy ?? 0.4) <= 0.2 ? "120ms" : "220ms",
    },
    motionEase: {
      $type: "cubicBezier",
      $value: "cubic-bezier(0.22, 1, 0.36, 1)",
    },
  };
}
