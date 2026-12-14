import { limits } from "../core.mjs";
export function copyIssues(s) {
  const bad = [];
  for (const pattern of [
    /lorem ipsum|\bTODO\b|insert (?:copy|title) here/i,
    /unlock your potential|revolutionize your workflow|in today's fast.paced world/i,
    /world's (?:first|best)|trusted by [\d,]+|#1 (?:platform|solution)/i,
  ])
    if (pattern.test(s.content)) bad.push(pattern.source);
  if (s.headings.length !== new Set(s.headings).size)
    bad.push("Repeated heading");
  if (s.controls.some((x) => /^(click here|button|cta)$/i.test(x.text)))
    bad.push("Unclear action");
  return bad;
}
const skip = (reason) => ({ reason });
const manual = (reason) => ({ blocked: reason });
export const inspectors = {
  layout: (s) => s.main === 1 && s.headings.length > 0,
  typography: (s) =>
    !!s.bodyFont && !s.fonts.some(([, state]) => state === "error"),
  colors: (s) => !s.axe.some((x) => x.id === "color-contrast"),
  geometry: (s) =>
    s.surfaces.filter(
      (e) => e.min < limits.radius_min || !Number.isFinite(e.min),
    ),
  backgrounds: (s) =>
    s.backgrounds.some(([cls]) =>
      String(cls).split(" ").includes(s.background),
    ),
  components: (s) =>
    s.controls.length > 0 &&
    s.controls.every((e) => e.visible && e.ref && s.verified.includes(e.ref)) &&
    s.verified.every((id) => s.controls.some((e) => e.ref === id)),
  interactions: (s) =>
    s.actions.length > 0 && s.actions.every((x) => x.pass) && !s.errors.length,
  motion: (s) =>
    s.reduced === 0 &&
    s.animations <= limits.max_animations &&
    s.actions.length > 0 &&
    s.actions.every((x) => x.delta && x.interrupted),
  scenes: (s) =>
    s.scenes
      ? manual("Review scroll sequence and fallback")
      : skip("No scene markers"),
  effects: (s) =>
    s.contexts > (s.width < 768 ? limits.constrained_webgl : limits.max_webgl)
      ? false
      : s.canvas
        ? manual("Verify canvas pixels, suspension and cleanup")
        : skip("No canvas"),
  media: (s) =>
    s.images.length ? s.images.filter((x) => !x.ok) : skip("No image elements"),
  icons: (s) => (s.icons ? s.badIcons : skip("No inline SVG")),
  diagrams: (s) => (s.diagrams ? s.badDiagrams : skip("No diagram markers")),
  copy: copyIssues,
  accessibility: (s) =>
    s.keyboard &&
    !s.axe.some((x) => ["critical", "serious"].includes(x.impact)),
  responsive: (s) => s.overflow <= 0 && s.afterOverflow <= 0,
  performance: (s) => s.bytes > 0 && s.bytes <= limits.max_bytes,
  resilience: (s) => s.stress.length > 0 && s.stress.every((n) => n <= 0),
  originality: () =>
    manual("Inspect structural signature and rendered originality"),
  coherence: () => manual("Review visual hierarchy and consistency"),
  provenance: (s) => s.planValid && s.credits && s.verified.length > 0,
  screenshots: (s) => s.captured,
  artifacts: (s) => s.planValid,
  policy: (s) =>
    limits.viewport_widths_css_px.includes(s.width) && s.actions.length > 0,
};
export function findings(s, registry) {
  return Object.entries(inspectors).map(([id, fn]) => {
    const rule = registry[id];
    const observed = fn(s);
    const result = observed?.reason
      ? "NOT_APPLICABLE"
      : observed?.blocked
        ? "BLOCKED"
        : (Array.isArray(observed) ? !observed.length : observed)
          ? "PASS"
          : "FAIL";
    return {
      rule: rule.id,
      inspector: id,
      severity: rule.severity,
      result,
      route: s.route,
      viewport: s.width,
      selector: observed?.[0]?.selector || "body",
      observed,
      expected: rule.description,
      evidence: s.evidence,
      reproduction: s.conditions,
      correction: rule.correction,
    };
  });
}
