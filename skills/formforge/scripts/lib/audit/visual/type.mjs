import { makeFinding } from "../evidence/report.mjs";

const GENERIC_FAMILIES = new Set([
  "sans-serif", "serif", "monospace", "system-ui", "ui-sans-serif", "ui-serif", "ui-monospace", "cursive", "fantasy",
]);

function normalizeFamily(name) {
  return String(name || "").replace(/["']/g, "").trim().toLowerCase();
}

export function inspectVisualType(ctx) {
  const snap = ctx.snapshot || {};
  const issues = [];

  if (!snap.bodyFont || !String(snap.bodyFont).trim()) {
    issues.push({ issue: "missing-computed-body-font" });
  }

  for (const hit of snap.inspectIssues || []) {
    if (hit.issue === "clipped-heading" || hit.issue === "split-identifier") {
      issues.push(hit);
    }
  }

  const erroredFonts = (snap.fonts || []).filter((f) => f.status === "error");
  for (const ef of erroredFonts) {
    issues.push({ issue: "font-face-load-error", family: ef.family, weight: ef.weight });
  }

  const plannedBody = ctx.tokens?.dtcg?.primitive?.typography?.bodyFamily?.$value || ctx.dna?.typography?.body || "";
  const plannedDisplay = ctx.tokens?.dtcg?.primitive?.typography?.displayFamily?.$value || ctx.dna?.typography?.display || "";
  const bodyNorm = normalizeFamily(snap.bodyFont);
  const loadedFamilies = new Set((snap.fonts || []).filter((f) => f.status === "loaded").map((f) => normalizeFamily(f.family)));

  for (const plannedRaw of [plannedBody, plannedDisplay].filter(Boolean)) {
    const primary = normalizeFamily(String(plannedRaw).split(",")[0]);
    if (!primary || GENERIC_FAMILIES.has(primary)) continue;
    // If font faces were declared in document.fonts and none loaded, fail
    const matchingFaces = (snap.fonts || []).filter((f) => normalizeFamily(f.family) === primary);
    if (matchingFaces.length > 0 && !loadedFamilies.has(primary)) {
      issues.push({ issue: "planned-font-not-loaded", family: primary });
    } else if (matchingFaces.length === 0 && plannedRaw === plannedBody && !bodyNorm.includes(primary) && loadedFamilies.size > 0) {
      issues.push({ issue: "planned-body-font-mismatch", expected: primary, observed: snap.bodyFont });
    }
  }

  return makeFinding({
    ruleId: "TYP-001",
    inspectorId: "visual/type",
    status: issues.length === 0 ? "PASS" : "FAIL",
    route: ctx.route,
    viewport: ctx.viewport,
    observed: {
      bodyFont: snap.bodyFont || "",
      loadedFontCount: loadedFamilies.size,
      issues,
    },
    expected: "Loaded planned fonts with zero clipped headings, split identifiers, or font errors",
    evidencePointer: ctx.evidenceFile,
    evidenceHash: ctx.evidenceHash,
    reproducibleConditions: ctx.conditions,
    correctionHint: "Verify font loading, fallback chain, and heading overflow containment",
  });
}
