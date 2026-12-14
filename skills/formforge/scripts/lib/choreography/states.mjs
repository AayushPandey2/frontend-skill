export const MOTION_CATEGORIES = Object.freeze(["state", "entry-exit", "gesture", "scroll", "data", "ambient"]);

export function classifyMotionFeedback(item) {
  const cls = item.motionClass || "static";
  if (cls === "state") return "state-feedback";
  if (cls === "gesture") return "gesture-response";
  if (cls === "scroll") return "scroll-choreography";
  if (cls === "data") return "data-transition";
  if (cls === "ambient") return "ambient-atmosphere";
  return "static";
}
