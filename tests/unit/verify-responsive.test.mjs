import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { validateSchema } from "../../skills/formforge/scripts/lib/core/schema.mjs";
import {
  getResponsiveViewports,
  analyzeResponsiveSnapshot,
  inspectResponsiveMatrix,
} from "../../skills/formforge/scripts/lib/verify/probe-v3.mjs";

test("getResponsiveViewports returns exact baseline [320,390,768,1440] and fullMatrix [320,360,390,768,1024,1440,1920]", () => {
  assert.deepEqual(
    getResponsiveViewports({ fullMatrix: false }).map((v) => v.width),
    [320, 390, 768, 1440],
  );
  assert.deepEqual(
    getResponsiveViewports({ fullMatrix: true }).map((v) => v.width),
    [320, 360, 390, 768, 1024, 1440, 1920],
  );
});

test("analyzeResponsiveSnapshot excludes legitimate internally scrollable containers from horizontal overflow", () => {
  const res = analyzeResponsiveSnapshot(
    {
      innerWidth: 320,
      innerHeight: 568,
      rootScrollWidth: 320,
      onlyInternalScrollContainers: true,
      overflowingElements: [
        { selector: "table.data-grid", left: 0, right: 680, overflowPx: 360, withinScrollContainer: true },
        { selector: ".code-block", left: 0, right: 540, overflowPx: 220, isScrollContainer: true },
      ],
      clippedElements: [],
      overlappingPairs: [],
      fixedHeaderObstructions: [],
      occludedTargets: [],
    },
    { route: "/metrics", viewport: { width: 320, height: 568, deviceScaleFactor: 1 } },
  );

  assert.equal(res.passed, true);
  assert.equal(res.horizontalOverflowPx, 0);
  assert.equal(res.issues.length, 0);
});

test("analyzeResponsiveSnapshot detects overflow, clipping, overlapping targets, fixed-header obstruction, and elementFromPoint occlusion", () => {
  const res = analyzeResponsiveSnapshot(
    {
      innerWidth: 320,
      innerHeight: 568,
      rootScrollWidth: 412,
      overflowingElements: [{ selector: ".hero-banner", left: 0, right: 412, overflowPx: 92 }],
      clippedElements: [{ selector: ".card-title", axis: "x", scrollWidth: 280, clientWidth: 180 }],
      overlappingPairs: [{ a: "#cta-primary", b: "#cta-secondary", overlapPx: 144 }],
      fixedHeaderObstructions: [{ selector: "#filter-btn", occludedBy: "#sticky-header" }],
      occludedTargets: [{ selector: "#submit-btn", occludedBy: ".floating-badge" }],
    },
    { route: "/", viewport: { width: 320, height: 568, deviceScaleFactor: 1 }, evidence: [".formforge/evidence/screenshots/index-320x568.png"] },
  );

  assert.equal(res.passed, false);
  assert.equal(res.horizontalOverflowPx, 92);
  assert.equal(res.issues.length, 5);
  assert.deepEqual(
    res.issues.map((i) => i.ruleId),
    [
      "RESPONSIVE_HORIZONTAL_OVERFLOW",
      "RESPONSIVE_CONTENT_CLIPPING",
      "RESPONSIVE_INTERACTIVE_OVERLAP",
      "RESPONSIVE_FIXED_HEADER_OBSTRUCTION",
      "RESPONSIVE_TARGET_OCCLUDED",
    ],
  );
  assert.equal(res.issues[0].severity, "CRITICAL");
  assert.equal(res.issues[0].criticalRequirement, true);

  for (const issue of res.issues) {
    assert.equal(validateSchema("issue", issue).valid, true);
  }
});

test("inspectResponsiveMatrix sweeps viewports and writes PNG screenshots under <project>/.formforge/evidence/screenshots/", async () => {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-resp-"));
  try {
    const viewportsSeen = [];
    const screenshotsWritten = [];
    let currentVp = { width: 320, height: 568 };

    const mockPage = {
      async setViewport(vp) {
        currentVp = vp;
        viewportsSeen.push(vp.width);
      },
      async captureScreenshot(outputPath) {
        fs.mkdirSync(path.dirname(outputPath), { recursive: true });
        fs.writeFileSync(outputPath, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
        screenshotsWritten.push(outputPath);
      },
      async evaluate(_fn, arg) {
        assert.equal(arg.op, "inspectResponsive");
        // Fail only at 320px to verify targeted per-viewport issue attribution
        if (currentVp.width === 320) {
          return {
            innerWidth: 320,
            innerHeight: 568,
            rootScrollWidth: 360,
            overflowingElements: [{ selector: "#wide-card", left: 0, right: 360, overflowPx: 40 }],
            clippedElements: [],
            overlappingPairs: [],
            fixedHeaderObstructions: [],
            occludedTargets: [],
          };
        }
        return {
          innerWidth: currentVp.width,
          innerHeight: currentVp.height,
          rootScrollWidth: currentVp.width,
          overflowingElements: [],
          clippedElements: [],
          overlappingPairs: [],
          fixedHeaderObstructions: [],
          occludedTargets: [],
        };
      },
    };

    const report = await inspectResponsiveMatrix(mockPage, {
      route: "/pricing",
      fullMatrix: true,
      captureScreenshots: true,
      projectDir,
    });

    assert.deepEqual(viewportsSeen, [320, 360, 390, 768, 1024, 1440, 1920]);
    assert.equal(report.ok, false);
    assert.equal(report.issues.length, 1);
    assert.equal(report.issues[0].viewport.width, 320);
    assert.deepEqual(report.issues[0].evidence, [".formforge/evidence/screenshots/pricing-320x568.png"]);
    assert.equal(validateSchema("issue", report.issues[0]).valid, true);
    assert.equal(screenshotsWritten.length, 7);
    for (const p of screenshotsWritten) {
      assert.equal(fs.existsSync(p), true);
      assert.equal(p.includes(`${path.sep}.formforge${path.sep}evidence${path.sep}screenshots${path.sep}`), true);
    }
  } finally {
    fs.rmSync(projectDir, { recursive: true, force: true });
  }
});
