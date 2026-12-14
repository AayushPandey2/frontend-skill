import { makeFinding } from "../evidence/report.mjs";

export function inspectVisualLayout(ctx) {
  const snap = ctx.snapshot || {};
  const issues = [];

  if (snap.mainCount !== 1) {
    issues.push({ issue: "invalid-main-landmark-count", mainCount: snap.mainCount ?? 0 });
  }
  if (!Array.isArray(snap.headings) || snap.headings.length === 0) {
    issues.push({ issue: "missing-visible-heading" });
  }
  for (const hit of snap.inspectIssues || []) {
    if (hit.issue === "heading-level-skipped") {
      issues.push(hit);
    }
  }

  return makeFinding({
    ruleId: "CMP-001",
    inspectorId: "visual/layout",
    status: issues.length === 0 ? "PASS" : "FAIL",
    route: ctx.route,
    viewport: ctx.viewport,
    observed: {
      mainCount: snap.mainCount ?? 0,
      headingsCount: (snap.headings || []).length,
      issues,
    },
    expected: "Exactly one visible <main> landmark, non-empty visible headings, and unbroken heading hierarchy",
    evidencePointer: ctx.evidenceFile,
    evidenceHash: ctx.evidenceHash,
    reproducibleConditions: ctx.conditions,
    correctionHint: "Ensure single <main> landmark, visible headings, and sequential heading levels",
  });
}
