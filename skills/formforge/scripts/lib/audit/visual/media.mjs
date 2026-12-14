import { makeFinding } from "../evidence/report.mjs";

export function inspectVisualMedia(ctx) {
  const images = ctx.snapshot?.images || [];
  if (images.length === 0) {
    return makeFinding({
      ruleId: "MED-001",
      inspectorId: "visual/media",
      status: "NOT_APPLICABLE",
      route: ctx.route,
      viewport: ctx.viewport,
      observed: { reason: "No <img> elements rendered on route" },
      expected: "All rendered images decode cleanly with explicit dimensions and alt attributes",
      evidencePointer: ctx.evidenceFile,
      evidenceHash: ctx.evidenceHash,
      reproducibleConditions: ctx.conditions,
      correctionHint: "No rendered images to check",
    });
  }

  const maxBroken = ctx.thresholds?.brokenRequiredAssetsAllowed ?? 0;
  const broken = images.filter((img) => !img.complete || img.naturalWidth === 0 || !img.hasAlt || !img.hasDimensions);
  const ok = broken.length <= maxBroken;

  return makeFinding({
    ruleId: "MED-001",
    inspectorId: "visual/media",
    status: ok ? "PASS" : "FAIL",
    route: ctx.route,
    viewport: ctx.viewport,
    observed: { totalImages: images.length, broken },
    expected: "All rendered images decode with naturalWidth > 0, alt text, and reserved dimensions",
    evidencePointer: ctx.evidenceFile,
    evidenceHash: ctx.evidenceHash,
    reproducibleConditions: ctx.conditions,
    correctionHint: "Fix broken image URLs, missing alt text, or missing width/height attributes",
  });
}
