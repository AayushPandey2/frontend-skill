import { test } from "node:test";
import assert from "node:assert/strict";

import { loadSchema, validateWithSchema } from "../../skills/formforge/scripts/lib/core/schema.mjs";
import { evaluateVisualSubstance } from "../../skills/formforge/scripts/lib/verify/substance.mjs";

const issueSchema = loadSchema("issue");

function assertIssuesValid(issues) {
  for (const issue of issues) {
    const res = validateWithSchema(issueSchema, issue);
    assert.equal(res.valid, true, `Issue ${issue.id} failed schema validation: ${JSON.stringify(res.errors)}`);
  }
}

test("substance: flags broken non-decorative images, unresolved skeletons, empty required regions, and placeholder charts", () => {
  const res = evaluateVisualSubstance({
    route: "/overview",
    viewport: { width: 390, height: 844, deviceScaleFactor: 2, label: "mobile-390" },
    images: [
      { selector: "img.hero", src: "/img/hero.jpg", alt: "Hero view", naturalWidth: 0, naturalHeight: 0, decorative: false },
      { selector: "img.decor", src: "/img/bg.png", alt: "", naturalWidth: 0, naturalHeight: 0, decorative: true },
    ],
    skeletons: [
      { selector: ".kpi-skeleton", visible: true, resolved: false, ariaBusy: true },
    ],
    charts: [
      { selector: "#revenue-chart", label: "Revenue Trend", hasCanvas: false, hasSvg: false, dataPointCount: 0 },
    ],
    svgs: [
      { selector: "svg.empty-illustration", shapeCount: 0, pathCount: 0, childCount: 0, visible: true },
    ],
    sections: [
      { selector: "section#testimonials", label: "Testimonials", required: true, textLength: 0, imageCount: 0, svgCount: 0, chartCount: 0, interactiveCount: 0 },
    ],
  });

  assert.equal(res.ok, false);
  assertIssuesValid(res.issues);
  const rules = new Set(res.issues.map((i) => i.ruleId));
  assert.ok(rules.has("SUBSTANCE_BROKEN_IMAGE"));
  assert.ok(rules.has("SUBSTANCE_UNRESOLVED_SKELETON"));
  assert.ok(rules.has("SUBSTANCE_PLACEHOLDER_CHART"));
  assert.ok(rules.has("SUBSTANCE_EMPTY_SVG"));
  assert.ok(rules.has("SUBSTANCE_EMPTY_REQUIRED_REGION"));
  // Decorative broken image should not be counted as broken non-decorative
  assert.equal(res.summary.brokenImages, 1);
});

test("substance: preserves intentional minimalist websites without photos and simple icon/logo SVGs", () => {
  const res = evaluateVisualSubstance({
    route: "/",
    images: [],
    svgs: [
      { selector: "svg.brand-logo", role: "logo", isLogo: true, shapeCount: 2, pathCount: 2, childCount: 2, visible: true },
      { selector: "svg.arrow-icon", role: "icon", isIcon: true, shapeCount: 1, pathCount: 1, childCount: 1, visible: true },
    ],
    charts: [],
    skeletons: [],
    sections: [
      { selector: "section.hero", required: true, expectsMedia: false, textLength: 140, imageCount: 0, svgCount: 1, chartCount: 0, interactiveCount: 2 },
    ],
  });

  assert.equal(res.ok, true);
  assert.deepEqual(res.issues, []);
  assert.equal(res.summary.minimalistAllowed, true);
});

test("substance: preserves data-focused dashboards with populated charts and zero photos", () => {
  const res = evaluateVisualSubstance({
    route: "/dashboard",
    images: [],
    svgs: [
      { selector: "svg.nav-icon", isIcon: true, pathCount: 1, visible: true },
    ],
    charts: [
      { selector: "#cpu-chart", label: "CPU Utilization", hasSvg: true, svgElementCount: 24, dataPointCount: 24 },
      { selector: "#mem-chart", label: "Memory Usage", hasCanvas: true, dataPointCount: 60 },
      { selector: "#empty-alerts", label: "Active Incidents", hasCanvas: false, hasSvg: false, dataPointCount: 0, intentionalEmptyState: true },
    ],
    skeletons: [
      { selector: ".table-skeleton", visible: false, resolved: true },
    ],
    sections: [
      { selector: "section.metrics", required: true, textLength: 320, imageCount: 0, svgCount: 2, chartCount: 2, interactiveCount: 4 },
    ],
  });

  assert.equal(res.ok, true);
  assert.deepEqual(res.issues, []);
  assert.equal(res.summary.dashboardAllowed, true);
});

test("substance: checks explicit visualManifest route media assignments without penalizing unmapped routes", () => {
  const manifest = {
    schemaVersion: "1.0.0",
    projectId: "editorial-site",
    assets: [
      {
        id: "hero-photo",
        category: "image",
        role: "hero",
        localPath: "assets/hero.webp",
        source: { type: "user-owned" },
        license: { identifier: null, status: "VERIFIED", attributionRequired: false, attributionText: null },
        usage: { routes: ["/about"], sections: ["hero"], decorative: false },
      },
    ],
  };

  // Unmapped route "/" with 0 photos passes cleanly (minimalist allowed)
  const homeRes = evaluateVisualSubstance({ route: "/", images: [] }, { visualManifest: manifest });
  assert.equal(homeRes.ok, true);

  // Mapped route "/about" with 0 rendered images flags missing expected manifest media
  const aboutRes = evaluateVisualSubstance({ route: "/about", images: [] }, { visualManifest: manifest });
  assert.equal(aboutRes.ok, false);
  assertIssuesValid(aboutRes.issues);
  assert.equal(aboutRes.issues[0].ruleId, "SUBSTANCE_MISSING_EXPECTED_MEDIA");
});
