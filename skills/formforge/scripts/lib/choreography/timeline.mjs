export function buildMotionTimeline(brief, dna, selectedItems) {
  const personality = dna.motionPersonality || "precise-restrained";
  const isQuiet = brief.motionProfile === "quiet";
  const durationBase = isQuiet ? 0 : personality === "precise-mechanical" ? 180 : 260;

  const events = selectedItems
    .filter((x) => x.category === "components" || x.category === "motion" || x.category === "effects" || x.category === "scenes")
    .map((item, idx) => ({
      id: `mot-ev-${idx + 1}-${item.id}`,
      targetId: item.id,
      class: item.motionClass || "state",
      trigger: (item.motionTriggers && item.motionTriggers[0]) || "interaction",
      startMs: idx * 40,
      durationMs: isQuiet ? 0 : (item.motionTiming?.durationMs || durationBase),
      properties: item.motionClass === "static" ? [] : ["transform", "opacity"],
      interruptionSafe: item.motionTiming?.interruptionSafe !== false,
      reducedMotionFallback: item.accessibilityContract?.reducedMotion || "instant-state",
    }));

  return {
    schemaVersion: "5.0.0",
    runId: brief.runId,
    personality,
    motionProfile: brief.motionProfile,
    events,
    offscreenPauseRequired: true,
    cleanupRequired: true,
  };
}
