import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

import {
  ALLOWED_EXPERIMENT_VIEWPORTS,
  SUPPORTED_EXPERIMENT_CHANGE_KINDS,
  VALID_SELECTION_STATUSES,
  VERIFICATION_TIERS,
  createBrowserBackend,
  createVariantSelectionRecord,
  runBrowserExperiment,
  validateExperimentInput,
} from "../../skills/formforge/scripts/lib/verify/backend.mjs";
import { EXIT_CODES, FormforgeError } from "../../skills/formforge/scripts/lib/core/errors.mjs";
import { detectBrowser } from "../../skills/formforge/scripts/lib/doctor/env-check.mjs";

function makeTempDir(prefix = "formforge-exp-test-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function hasUsableBrowser() {
  const detected = detectBrowser();
  return Boolean(
    detected.executablePath &&
      (detected.status === "FOUND_BUT_UNVERIFIED" || detected.status === "AVAILABLE"),
  );
}

// 1x1 PNGs (distinct bytes for img-a vs img-b)
const PNG_A = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
const PNG_B = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

function makeValidSpec(overrides = {}) {
  return {
    schemaVersion: "1.0.0",
    experimentId: "exp-hero-01",
    route: "/",
    target: { selector: "#hero-title" },
    objective: "Improve hero headline legibility and CTA responsiveness",
    maxVariants: 3,
    variants: [
      {
        id: "v1-typography",
        label: "Crisp Scale",
        changes: [
          { selector: "#hero-title", property: "font-size", value: "44px" },
          { selector: "#hero-title", property: "color", value: "rgb(17, 24, 39)" },
        ],
      },
    ],
    ...overrides,
  };
}

function startExperimentServer() {
  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url, "http://127.0.0.1");
    if (reqUrl.pathname === "/") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Experiment Fixture</title>
  <style>
    body { margin: 0; font-family: sans-serif; background: #ffffff; color: #1f2937; }
    main { padding: 24px; max-width: 960px; margin: 0 auto; }
    #hero-title { font-size: 32px; color: rgb(31, 41, 55); margin: 0 0 16px 0; }
    #hero-img { width: 240px; height: 140px; object-fit: fill; object-position: 50% 50%; display: block; margin-bottom: 16px; }
    #cta-btn { padding: 12px 20px; font-size: 16px; background: #1d4ed8; color: #ffffff; border: 0; border-radius: 6px; }
  </style>
</head>
<body>
  <main>
    <h1 id="hero-title">Formforge Studio</h1>
    <img id="hero-img" src="/img-a.png" alt="Studio preview" />
    <button id="cta-btn" type="button">Launch</button>
    <div id="status" role="status">idle</div>
  </main>
  <script>
    document.getElementById("cta-btn").addEventListener("click", () => {
      document.getElementById("status").textContent = "launched";
    });
  </script>
</body>
</html>`);
      return;
    }
    if (reqUrl.pathname === "/img-a.png") {
      res.writeHead(200, { "Content-Type": "image/png" });
      res.end(PNG_A);
      return;
    }
    if (reqUrl.pathname === "/img-b.png") {
      res.writeHead(200, { "Content-Type": "image/png" });
      res.end(PNG_B);
      return;
    }
    res.writeHead(404);
    res.end("Not found");
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise((r) => server.close(() => r())),
      });
    });
  });
}

test("exports canonical experiment constants", () => {
  assert.deepEqual(
    ALLOWED_EXPERIMENT_VIEWPORTS.map((v) => `${v.width}x${v.height}`),
    ["1440x900", "768x1024", "320x568"],
  );
  assert.deepEqual(VALID_SELECTION_STATUSES, [
    "SELECTED",
    "NO_IMPROVEMENT",
    "REQUIRES_FURTHER_EXPERIMENT",
    "VISUAL_REVIEW_BLOCKED",
    "FUNCTIONAL_REGRESSION",
  ]);
  assert.deepEqual(SUPPORTED_EXPERIMENT_CHANGE_KINDS, [
    "css",
    "image-crop",
    "image-candidate",
    "motion",
  ]);
});

test("validateExperimentInput accepts valid multi-kind specs and rejects maxVariants > 3, duplicate IDs, and JS/URL injection", () => {
  // Valid spec with css, image-crop, image-candidate, motion, loopback & whitelisted font URLs
  const valid = validateExperimentInput(
    makeValidSpec({
      variants: [
        {
          id: "v1",
          changes: [
            { selector: "#hero-title", property: "font-size", value: "42px" },
            {
              selector: "body",
              property: "background-image",
              value: "url('https://fonts.gstatic.com/s/inter/v12/font.woff2')",
            },
          ],
        },
        {
          id: "v2",
          changes: [
            {
              kind: "image-crop",
              selector: "#hero-img",
              objectFit: "cover",
              objectPosition: "25% 75%",
            },
            {
              kind: "motion",
              selector: "#cta-btn",
              transition: "transform 180ms ease",
            },
          ],
        },
        {
          id: "var-c",
          changes: [
            {
              kind: "image-candidate",
              selector: "#hero-img",
              src: "http://127.0.0.1:4173/hero-alt.png",
              alt: "Alternative hero",
            },
          ],
        },
      ],
    }),
  );
  assert.equal(valid.valid, true);
  assert.equal(valid.variants.length, 3);
  assert.deepEqual(valid.viewports.map((v) => v.width), [1440, 768, 320]);

  // Reject maxVariants > 3
  assert.throws(
    () => validateExperimentInput(makeValidSpec({ maxVariants: 4 })),
    (err) => err instanceof FormforgeError && err.code === "BAD_ARGS" && err.exitCode === EXIT_CODES.BAD_ARGS,
  );

  // Reject > 3 variants
  assert.throws(
    () =>
      validateExperimentInput(
        makeValidSpec({
          variants: [1, 2, 3, 4].map((n) => ({
            id: `v${n}`,
            changes: [{ selector: "#hero-title", property: "font-size", value: `${30 + n}px` }],
          })),
        }),
      ),
    (err) => err instanceof FormforgeError && err.code === "BAD_ARGS" && err.exitCode === 2,
  );

  // Reject duplicate variant.id
  assert.throws(
    () =>
      validateExperimentInput(
        makeValidSpec({
          variants: [
            { id: "dup", changes: [{ selector: "#hero-title", property: "color", value: "red" }] },
            { id: "dup", changes: [{ selector: "#hero-title", property: "color", value: "blue" }] },
          ],
        }),
      ),
    (err) => err instanceof FormforgeError && err.code === "BAD_ARGS" && err.exitCode === 2,
  );

  // Reject empty objective & wrong schemaVersion
  assert.throws(
    () => validateExperimentInput(makeValidSpec({ objective: "   " })),
    (err) => err instanceof FormforgeError && err.exitCode === 2,
  );
  assert.throws(
    () => validateExperimentInput(makeValidSpec({ schemaVersion: "2.0.0" })),
    (err) => err instanceof FormforgeError && err.exitCode === 2,
  );

  // Reject out-of-range viewport (< 320 or > 3840)
  assert.throws(
    () => validateExperimentInput(makeValidSpec({ viewports: [280] })),
    (err) => err instanceof FormforgeError && err.exitCode === 2,
  );

  // Reject JS injection / @import / unapproved external URLs
  const maliciousValues = [
    "<script>alert(1)</script>",
    "javascript:alert(1)",
    "expression(alert(1))",
    "red; onclick=alert(1)",
    "eval('1+1')",
    "@import url('https://evil.example.com/a.css')",
    "url('https://evil.example.com/tracker.png')",
    "url('data:image/svg+xml;base64,PHN2Zz4=')",
  ];
  for (const payload of maliciousValues) {
    assert.throws(
      () =>
        validateExperimentInput(
          makeValidSpec({
            variants: [
              {
                id: "evil",
                changes: [{ selector: "#hero-title", property: "background", value: payload }],
              },
            ],
          }),
        ),
      (err) => err instanceof FormforgeError && err.code === "BAD_ARGS" && err.exitCode === 2,
      `Expected payload to be rejected: ${payload}`,
    );
  }
});

test("createVariantSelectionRecord validates statuses, supports NO_IMPROVEMENT, and never fabricates observations", () => {
  const noImprovement = createVariantSelectionRecord({
    experimentId: "exp-hero-01",
    selectionStatus: "NO_IMPROVEMENT",
    creativeObjective: "Increase hero contrast and readability",
    selectionRationale: "All variants produced negligible readability improvement at 320px.",
    rejectedVariants: [{ variantId: "v1", reason: "Wrapped into 4 lines on mobile" }],
  });
  assert.equal(noImprovement.selectionStatus, "NO_IMPROVEMENT");
  assert.equal(noImprovement.selectedVariantId, null);
  assert.deepEqual(noImprovement.concretePixelObservations, []);
  assert.deepEqual(noImprovement.fullResolutionReviews, []);
  assert.equal(noImprovement.rejectedVariants.length, 1);

  const selected = createVariantSelectionRecord({
    experimentId: "exp-hero-01",
    selectedVariantId: "v2",
    selectionStatus: "SELECTED",
    creativeObjective: "Improve hero focal crop",
    selectionRationale: "Variant v2 keeps subject centered across 1440px and 320px.",
    concretePixelObservations: ["At 320px, hero image focal crop preserved top margin without clipping."],
    fullResolutionReviews: [{ variantId: "v2", viewport: 1440, reviewed: true }],
  });
  assert.equal(selected.selectionStatus, "SELECTED");
  assert.equal(selected.selectedVariantId, "v2");
  assert.equal(selected.concretePixelObservations.length, 1);

  // Invalid status rejected
  assert.throws(
    () =>
      createVariantSelectionRecord({
        experimentId: "exp-hero-01",
        selectionStatus: "WINNER",
        creativeObjective: "obj",
        selectionRationale: "rat",
      }),
    (err) => err instanceof FormforgeError && err.code === "BAD_ARGS" && err.exitCode === 2,
  );

  // SELECTED without selectedVariantId rejected
  assert.throws(
    () =>
      createVariantSelectionRecord({
        experimentId: "exp-hero-01",
        selectionStatus: "SELECTED",
        creativeObjective: "obj",
        selectionRationale: "rat",
      }),
    (err) => err instanceof FormforgeError && err.code === "BAD_ARGS" && err.exitCode === 2,
  );
});

test("runBrowserExperiment detects cleanup failure and halts immediately with revertAllClean: false", async () => {
  let injectCount = 0;
  let revertCalls = 0;
  const mockPage = {
    url: () => "http://127.0.0.1:3000/",
    async setViewport() {},
    async evaluate(fn, arg) {
      if (arg?.op === "waitReady") return { ok: true, scrollX: 0, scrollY: 0 };
      if (arg?.op === "snapshotTargets") {
        // First snapshot (baseline) is clean; post-cleanup snapshot still has leftover style tag!
        if (revertCalls > 0) {
          return {
            expStyleCount: 1,
            expAttrCount: 0,
            snapshots: {
              "#hero-title": [{ props: { "font-size": "44px" }, attrs: {} }],
            },
          };
        }
        return {
          expStyleCount: 0,
          expAttrCount: 0,
          snapshots: {
            "#hero-title": [{ props: { "font-size": "32px" }, attrs: {} }],
          },
        };
      }
      if (arg?.op === "applyVariant") {
        injectCount += 1;
        return { ok: true, expStyleCount: 1, attrBackupCount: 0, attrBackups: [] };
      }
      if (arg?.op === "verifyOverride") {
        return { styleTagsPresent: 1, overrideVerified: true, probeResults: [], activeAnimationsCount: 0 };
      }
      if (arg?.op === "cleanupVariant") {
        revertCalls += 1;
        return { cleaned: true };
      }
      if (arg?.op === "inspectResponsive") {
        return {
          viewportWidth: 1440,
          viewportHeight: 900,
          scrollWidth: 1440,
          scrollHeight: 900,
          overflowingElements: [],
          clippedTexts: [],
          occludedControls: [],
        };
      }
      return {};
    },
    async captureScreenshot(outPath) {
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, PNG_A);
      return { path: outPath, bytes: PNG_A.length };
    },
  };

  const tmpProject = makeTempDir("formforge-exp-dirty-");
  try {
    const spec = makeValidSpec({
      viewports: [1440],
      variants: [
        {
          id: "v1-dirty",
          changes: [{ selector: "#hero-title", property: "font-size", value: "44px" }],
        },
        {
          id: "v2-never-runs",
          changes: [{ selector: "#hero-title", property: "font-size", value: "48px" }],
        },
      ],
    });

    const report = await runBrowserExperiment(mockPage, spec, { projectDir: tmpProject });
    assert.equal(report.revertAllClean, false);
    assert.equal(report.haltedOnCleanupFailure, true);
    assert.equal(report.sessionStatus, "DIRTY_SESSION_HALTED");
    assert.equal(injectCount, 1, "Must halt immediately after variant 1 fails cleanup");
    assert.equal(report.variants.length, 1);
    assert.equal(report.variants[0].revertedCleanly, false);
    assert.ok(report.variants[0].cleanupErrors.length >= 1);
    assert.ok(report.limitations.some((l) => /halted/i.test(l)));
  } finally {
    fs.rmSync(tmpProject, { recursive: true, force: true });
  }
});

test(
  "runBrowserExperiment executes baseline + 3 isolated variants in real Chromium CDP and verifies revertAllClean: true",
  { skip: !hasUsableBrowser() },
  async () => {
    const server = await startExperimentServer();
    const tmpProject = makeTempDir("formforge-exp-live-");
    let backend = null;

    try {
      backend = await createBrowserBackend({ url: server.baseUrl, backend: "cdp" });
      const page = await backend.openPage();

      const spec = makeValidSpec({
        experimentId: "exp-studio-01",
        viewports: [1440, 768, 320],
        variants: [
          {
            id: "v1-scale",
            label: "Larger Display Title",
            hypothesis: "44px title improves hierarchy",
            changes: [
              { selector: "#hero-title", property: "font-size", value: "44px" },
              { selector: "#hero-title", property: "color", value: "rgb(15, 23, 42)" },
            ],
          },
          {
            id: "v2-crop-motion",
            label: "Focal Crop + Motion",
            changes: [
              {
                kind: "image-crop",
                selector: "#hero-img",
                objectFit: "cover",
                objectPosition: "20% 80%",
              },
              {
                kind: "motion",
                selector: "#cta-btn",
                transition: "transform 180ms ease",
              },
            ],
          },
          {
            id: "var-img-candidate",
            label: "Alternate Hero Image",
            changes: [
              {
                kind: "image-candidate",
                selector: "#hero-img",
                src: "/img-b.png",
                alt: "Alternate studio preview",
              },
            ],
          },
        ],
      });

      const report = await runBrowserExperiment(page, spec, {
        baseUrl: server.baseUrl,
        projectDir: tmpProject,
        verificationTier: VERIFICATION_TIERS.LIVE_CDP,
        buildIdentity: "build-test",
        testedRevision: "rev-head",
        probeFunctional: true,
        checkAccessibility: true,
      });

      assert.equal(report.experimentId, "exp-studio-01");
      assert.equal(report.verificationTier, VERIFICATION_TIERS.LIVE_CDP);
      assert.equal(report.contactSheetPath, null);
      assert.equal(report.revertAllClean, true);
      assert.equal(report.haltedOnCleanupFailure, false);
      assert.equal(report.sessionStatus, "CLEAN");

      // Baseline screenshots across [1440, 768, 320]
      assert.equal(report.baselineEvidence.screenshots.length, 3);
      for (const shot of report.baselineEvidence.screenshots) {
        assert.ok(fs.existsSync(shot.path));
        assert.ok(shot.pointer.startsWith(".formforge/evidence/baseline/"));
      }

      // All 3 variants verified & reverted cleanly
      assert.equal(report.variants.length, 3);
      for (const v of report.variants) {
        assert.equal(v.overrideVerified, true, `Expected overrideVerified for ${v.variantId}`);
        assert.equal(v.revertedCleanly, true, `Expected revertedCleanly for ${v.variantId}`);
        assert.deepEqual(v.cleanupErrors, []);
        assert.equal(v.screenshots.length, 3);
        for (const shot of v.screenshots) {
          assert.ok(fs.existsSync(shot.path));
          assert.ok(shot.pointer.startsWith(".formforge/evidence/variants/"));
        }
        assert.equal(v.responsive.ok, true);
        assert.ok(v.probe);
        assert.ok(v.accessibility);
      }

      assert.equal(report.fullResolutionReviewRequirements.required, true);
      assert.equal(report.fullResolutionReviewRequirements.performed, false);
      assert.equal(report.fullResolutionReviewRequirements.evidencePointers.length, 9);

      // Final DOM & computed style check in live Chromium
      const finalDom = await page.evaluate(() => ({
        expStyles: document.querySelectorAll("[data-formforge-exp]").length,
        expAttrs: document.querySelectorAll("[data-formforge-exp-attr]").length,
        titleFontSize: getComputedStyle(document.getElementById("hero-title")).fontSize,
        titleColor: getComputedStyle(document.getElementById("hero-title")).color,
        imgSrc: document.getElementById("hero-img").getAttribute("src"),
        imgAlt: document.getElementById("hero-img").getAttribute("alt"),
        imgObjectFit: getComputedStyle(document.getElementById("hero-img")).objectFit,
      }));

      assert.equal(finalDom.expStyles, 0);
      assert.equal(finalDom.expAttrs, 0);
      assert.equal(finalDom.titleFontSize, "32px");
      assert.equal(finalDom.titleColor, "rgb(31, 41, 55)");
      assert.equal(finalDom.imgSrc, "/img-a.png");
      assert.equal(finalDom.imgAlt, "Studio preview");
      assert.equal(finalDom.imgObjectFit, "fill");

      await page.close();
    } finally {
      if (backend) await backend.close();
      fs.rmSync(tmpProject, { recursive: true, force: true });
      await server.close();
    }
  },
);
