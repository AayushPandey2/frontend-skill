/**
 * Deterministic critique calibration examples with known planted defects and expected score bands.
 */
export const CALIBRATION_FIXTURES = Object.freeze([
  {
    id: "cal-generic-dark-slop",
    expectedApproved: false,
    expectedScoreRange: [25, 58],
    knownDefects: ["generic-purple-glow", "ungrounded-marketing-claims", "low-contrast-muted-copy"],
    brief: "Build a clinical laboratory diagnostic portal for pathology technicians.",
    summary: "Neon glassmorphism hero with unrelated futuristic claims and unstyled form controls.",
  },
  {
    id: "cal-broken-hierarchy",
    expectedApproved: false,
    expectedScoreRange: [40, 68],
    knownDefects: ["missing-main-landmark", "skipped-heading-levels", "clipped-mobile-headline"],
    brief: "Build a developer CLI documentation hub.",
    summary: "Clean typography tokens but heading jumps h1->h4 and 320px title clips cleanly.",
  },
  {
    id: "cal-grounded-architectural-monograph",
    expectedApproved: true,
    expectedScoreRange: [88, 100],
    knownDefects: [],
    brief: "Build an architectural studio monograph showcasing structural timber works.",
    summary: "Editorial grid cadence, loaded display serif + readable sans, tactile surface contrast, >=8px applicable radii, complete zero-overflow responsive views.",
  },
]);

export function runCalibrationCheck(scoreFn) {
  const results = [];
  for (const fx of CALIBRATION_FIXTURES) {
    const out = scoreFn(fx);
    const inRange = out.totalScore >= fx.expectedScoreRange[0] && out.totalScore <= fx.expectedScoreRange[1];
    const approvalMatch = Boolean(out.approved) === fx.expectedApproved;
    const recalled = fx.knownDefects.filter((d) => (out.detectedDefects || []).includes(d));
    results.push({
      id: fx.id,
      passed: inRange && approvalMatch && recalled.length === fx.knownDefects.length,
      inRange,
      approvalMatch,
      defectRecall: fx.knownDefects.length ? recalled.length / fx.knownDefects.length : 1,
      observedScore: out.totalScore,
    });
  }
  return {
    allPassed: results.every((r) => r.passed),
    results,
  };
}
