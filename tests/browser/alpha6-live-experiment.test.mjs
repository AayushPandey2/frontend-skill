import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

import {
  createBrowserBackend,
  inspectLivePage,
  runBrowserExperiment,
  createVariantSelectionRecord,
} from "../../skills/formforge/scripts/lib/verify/backend.mjs";
import {
  generateContactSheet,
  compareScreenshotsMad,
} from "../../skills/formforge/scripts/lib/verify/contact-sheet.mjs";

const PNG_1X1_BLUE = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR42mNk+M9QzwAEjDAGNAAAAw8BAf6b4+wAAAAASUVORK5CYII=",
  "base64",
);
const PNG_1X1_GOLD = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR42mP8z8BQzwAEjDAGNAADGwIBfT4fkgAAAABJRU5ErkJggg==",
  "base64",
);

const STUDIO_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Alpha.6 Experiment Benchmark</title>
  <style>
    :root { --surface: #ffffff; --ink: #111827; --accent: #1d4ed8; --hero-gap: 16px; }
    body { margin: 0; font-family: system-ui, sans-serif; color: var(--ink); background: var(--surface); }
    #hero { display: grid; gap: var(--hero-gap); padding: 24px; max-width: 960px; margin: 0 auto; }
    #hero h1 { font-size: 2rem; line-height: 1.2; margin: 0; }
    #hero-img { width: 100%; max-width: 320px; height: 160px; object-fit: cover; object-position: 50% 50%; display: block; }
    .card-btn { padding: 10px 16px; min-height: 44px; background: var(--accent); color: #ffffff; border: 0; transition: transform 180ms ease; }
    .motion-box { width: 120px; height: 40px; background: #1e293b; color: #ffffff; transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1); }
    @media (prefers-reduced-motion: reduce) {
      .card-btn, .motion-box { transition-duration: 0.01ms !important; }
    }
  </style>
</head>
<body>
  <main>
    <section id="hero" aria-label="Hero showcase">
      <h1>Precision Architecture</h1>
      <p>Verified browser visual experimentation surface.</p>
      <img id="hero-img" src="/assets/hero-a.png" alt="Product visual" width="320" height="160" />
      <button id="cta-btn" class="card-btn" type="button" aria-expanded="false" aria-controls="cta-info">Explore</button>
      <div id="cta-info" hidden>Expanded panel details</div>
      <div id="motion-demo" class="motion-box">Motion</div>
    </section>
  </main>
  <script>
    document.getElementById("cta-btn").addEventListener("click", (e) => {
      const panel = document.getElementById("cta-info");
      const next = e.currentTarget.getAttribute("aria-expanded") !== "true";
      e.currentTarget.setAttribute("aria-expanded", String(next));
      panel.hidden = !next;
    });
  </script>
</body>
</html>`;

async function startAssetServer() {
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, "http://127.0.0.1").pathname;
    if (pathname === "/assets/hero-a.png") {
      res.writeHead(200, { "content-type": "image/png" });
      res.end(PNG_1X1_BLUE);
      return;
    }
    if (pathname === "/assets/hero-b.png") {
      res.writeHead(200, { "content-type": "image/png" });
      res.end(PNG_1X1_GOLD);
      return;
    }
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(STUDIO_HTML);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { server, baseUrl: `http://127.0.0.1:${server.address().port}` };
}

describe("Alpha.6 real Chromium live inspection, experiments C/D/E/F, isolation & contact sheet", () => {
  it("runs targeted inspect with removable overlays, executes typography/crop/motion variants cleanly with MAD=0.0 cleanup parity, generates contact sheet, and handles NO_IMPROVEMENT", async (t) => {
    const projDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-a6-live-exp-"));
    const { server, baseUrl } = await startAssetServer();
    let backend = null;
    let page = null;

    t.after(async () => {
      if (page) await page.close().catch(() => {});
      if (backend) await backend.close().catch(() => {});
      await new Promise((r) => server.close(r));
      fs.rmSync(projDir, { recursive: true, force: true });
    });

    backend = await createBrowserBackend({ url: baseUrl, projectDir: projDir });
    page = await backend.openPage();

    await page.navigate(baseUrl);

    // 1. Targeted --inspect with removable overlays
    const inspected = await inspectLivePage(page, {
      url: baseUrl,
      route: "/",
      selector: "#hero",
      viewports: [1440, 320],
      overlays: true,
      projectDir: projDir,
      verificationTier: backend.verificationTier,
    });
    assert.equal(inspected.target.selector, "#hero");
    assert.ok(inspected.typography);
    assert.ok(inspected.geometry);
    assert.ok(inspected.annotatedEvidencePointers.length > 0);
    assert.ok(inspected.browserEvidencePointers.length > 0);
    const overlaysRemaining = await page.evaluate(() => document.querySelectorAll("[data-formforge-overlay]").length);
    assert.equal(overlaysRemaining, 0, "Diagnostic overlays must be removed before finishing inspection");

    const preExpShot = path.join(projDir, ".formforge/evidence/pre-exp-1440.png");
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    await page.captureScreenshot(preExpShot);

    // 2. Experiments A/C/D/E: Typography, Component button, Wallpaper/Crop, and Motion
    const expSpec = {
      schemaVersion: "1.0.0",
      experimentId: "studio-refinement",
      route: "/",
      target: { selector: "#hero" },
      objective: "Evaluate typography scale, hero focal crop, button prominence, and motion timing without breaking interaction",
      viewports: [1440, 768, 320],
      maxVariants: 3,
      variants: [
        {
          id: "variant-a-type",
          description: "Typography-led spacing and display rhythm",
          changes: [
            { kind: "css", selector: "#hero h1", property: "font-size", value: "3rem" },
            { kind: "css", selector: "#hero", property: "gap", value: "28px" },
          ],
        },
        {
          id: "variant-b-crop",
          description: "Approved local image swap + top-weighted focal crop",
          changes: [
            { kind: "image-candidate", selector: "#hero-img", src: "/assets/hero-b.png" },
            { kind: "image-crop", selector: "#hero-img", objectFit: "cover", objectPosition: "50% 25%" },
          ],
        },
        {
          id: "variant-c-motion",
          description: "Crisper component transition while keeping interaction functional",
          changes: [
            { kind: "motion", selector: ".motion-box", duration: "140ms", easing: "cubic-bezier(0.2, 0.8, 0.2, 1)", transform: "translateX(4px)" },
          ],
        },
      ],
    };

    const expRes = await runBrowserExperiment(page, expSpec, {
      baseUrl,
      projectDir: projDir,
      verificationTier: backend.verificationTier,
      probeFunctional: true,
      checkAccessibility: true,
    });
    assert.equal(expRes.revertAllClean, true, `Expected revertAllClean=true, limitations=${JSON.stringify(expRes.limitations)}`);
    assert.equal(expRes.variants.length, 3);
    for (const v of expRes.variants) {
      assert.equal(v.overrideVerified, true);
      assert.equal(v.revertedCleanly, true);
      assert.equal(v.screenshots.length, 3);
    }

    // Verify cleanup parity MAD === 0.0 against pre-experiment screenshot at 1440x900
    const postExpShot = path.join(projDir, ".formforge/evidence/post-exp-1440.png");
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    await page.captureScreenshot(postExpShot);
    const cleanupParity = await compareScreenshotsMad(page, preExpShot, postExpShot, { threshold: 0.0 });
    assert.equal(cleanupParity.comparable, true);
    assert.equal(cleanupParity.mad, 0, `Expected MAD=0.0 after experiment cleanup, got ${cleanupParity.mad}`);
    assert.equal(cleanupParity.parityPassed, true);

    // 3. Contact sheet generation + mandatory full-resolution review contract
    const sheet = await generateContactSheet(
      backend,
      {
        title: expSpec.objective,
        experimentId: expSpec.experimentId,
        route: "/",
        mode: "experiment",
        rows: [
          {
            id: "baseline",
            label: "Baseline",
            cells: expRes.baselineEvidence.screenshots.map((s) => ({
              viewportWidth: s.width,
              label: `${s.width}px`,
              imagePath: s.path,
            })),
          },
          ...expRes.variants.map((v) => ({
            id: v.variantId,
            label: v.variantId,
            cells: v.screenshots.map((s) => ({
              viewportWidth: s.width,
              label: `${s.width}px`,
              imagePath: s.path,
            })),
          })),
        ],
      },
      { projectDir: projDir },
    );
    assert.equal(fs.existsSync(sheet.contactSheetPath), true);
    assert.deepEqual([...fs.readFileSync(sheet.contactSheetPath).subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
    assert.equal(sheet.fullResolutionReview.required, true);
    assert.equal(sheet.fullResolutionReview.performed, false);
    assert.equal(sheet.contextBudget.compositeImages, 1);

    // 4. Experiment F: Legitimate NO_IMPROVEMENT selection record preserving baseline
    const noImprovement = createVariantSelectionRecord({
      experimentId: expSpec.experimentId,
      selectionStatus: "NO_IMPROVEMENT",
      selectedVariantId: null,
      creativeObjective: expSpec.objective,
      concretePixelObservations: ["Baseline 3rem headline spacing already balances product card silhouette better than oversized variants."],
      rejectedVariants: [{ id: "variant-a-type", reason: "Increased vertical hero bloat on 320px mobile." }],
      selectionRationale: "Retain baseline composition rather than applying an unmotivated change.",
    });
    assert.equal(noImprovement.selectionStatus, "NO_IMPROVEMENT");
    assert.equal(noImprovement.selectedVariantId, null);
  });
});
