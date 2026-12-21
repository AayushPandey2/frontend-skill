import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

import {
  VERIFICATION_TIERS,
  createBrowserBackend,
  inspectLivePage,
} from "../../skills/formforge/scripts/lib/verify/backend.mjs";
import { EXIT_CODES, FormforgeError } from "../../skills/formforge/scripts/lib/core/errors.mjs";
import { SKILL_ROOT } from "../../skills/formforge/scripts/lib/core/paths.mjs";
import { detectBrowser } from "../../skills/formforge/scripts/lib/doctor/env-check.mjs";

function makeTempDir(prefix = "formforge-inspect-test-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function hasUsableBrowser() {
  const detected = detectBrowser();
  return Boolean(
    detected.executablePath &&
      (detected.status === "FOUND_BUT_UNVERIFIED" || detected.status === "AVAILABLE"),
  );
}

// 1x1 transparent PNG
const SAMPLE_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

const FIXTURE_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Inspect Live Page Fixture</title>
  <style>
    body { margin: 0; font-family: sans-serif; background: #ffffff; color: #111827; }
    header { padding: 16px; background: #f3f4f6; display: flex; gap: 12px; }
    #hero { padding: 32px 24px; display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
    #hero h1 { font-size: 36px; line-height: 1.2; margin: 0 0 12px 0; }
    #hero p { font-size: 16px; line-height: 1.5; max-width: 60ch; }
    .card { padding: 16px; border: 1px solid #d1d5db; }
    .hero-photo { width: 320px; height: 180px; object-fit: cover; object-position: 50% 25%; }
    .tiny-btn { width: 16px; height: 16px; padding: 0; border: 0; }
    .animated-cta { transition: transform 180ms ease; padding: 12px 20px; }
  </style>
</head>
<body>
  <header>
    <nav aria-label="Primary">
      <a href="#hero">Hero</a>
    </nav>
  </header>
  <main>
    <section id="hero" data-section-id="hero" aria-label="Hero Section">
      <div>
        <h1>Design Workbench</h1>
        <h3>Skipped H2 Heading</h3>
        <p>Measured editorial copy with crisp contrast and predictable wrapping across viewports.</p>
        <button type="button" class="animated-cta">Save</button>
        <button type="button">Cancel</button>
        <button type="button" class="tiny-btn" aria-label="Tiny">x</button>
      </div>
      <div>
        <img class="hero-photo" src="/hero.png" alt="Hero preview" />
        <img id="broken-img" src="/missing.png" alt="Missing asset" />
      </div>
    </section>
    <section id="cards">
      <article class="card">Card One</article>
      <article class="card">Card Two</article>
    </section>
  </main>
</body>
</html>`;

function startInspectServer() {
  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url, "http://127.0.0.1");
    if (reqUrl.pathname === "/" || reqUrl.pathname === "/landing") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(FIXTURE_HTML);
      return;
    }
    if (reqUrl.pathname === "/hero.png") {
      res.writeHead(200, { "Content-Type": "image/png" });
      res.end(SAMPLE_PNG);
      return;
    }
    res.writeHead(404, { "Content-Type": "text/plain" });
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

test("inspectLivePage rejects invalid inputs, ambiguous mocks, and SKILL_ROOT writes deterministically", async () => {
  await assert.rejects(
    () => inspectLivePage(null),
    (err) => err instanceof FormforgeError && err.code === "BAD_ARGS" && err.exitCode === EXIT_CODES.BAD_ARGS,
  );

  const mockPage = {
    url: () => "http://127.0.0.1:3000/",
    async evaluate(fn, arg) {
      if (arg?.op === "injectOverlays") return { injected: 1, overlayCount: 1 };
      if (arg?.op === "removeOverlays") return { remainingOverlays: 1 }; // Simulate stuck overlay!
      if (arg?.op === "countOverlays") return { remainingOverlays: 0 };
      return {
        error: null,
        resolvedCount: 1,
        resolvedSelectors: ["#hero"],
        viewport: { width: 1440, height: 900, scrollWidth: 1440, scrollHeight: 900, horizontalOverflowPx: 0, devicePixelRatio: 1, aspectRatio: 1.6 },
        targetBoxes: [],
        composition: [],
        overflowElements: [],
        typographySamples: [],
        headingHierarchy: { headings: [], skippedLevels: [], h1Count: 1 },
        rawContrastSamples: [],
        mediaObservations: [],
        interactiveControls: [],
        animationDeclarations: [],
        rawInventory: [],
      };
    },
    async captureScreenshot() {
      return { path: "/tmp/mock.png", bytes: 4 };
    },
  };

  // Empty target object rejected
  await assert.rejects(
    () => inspectLivePage(mockPage, { target: {} }),
    (err) => err instanceof FormforgeError && err.code === "BAD_ARGS" && err.exitCode === 2,
  );

  // Skill immutability enforced on projectDir inside SKILL_ROOT
  await assert.rejects(
    () => inspectLivePage(mockPage, { projectDir: SKILL_ROOT }),
    (err) =>
      err instanceof FormforgeError &&
      err.code === "SKILL_IMMUTABILITY_VIOLATION" &&
      err.exitCode === EXIT_CODES.BLOCKED,
  );

  // Stuck overlay triggers OVERLAY_CLEANUP_FAILED before clean screenshot
  const tmpOut = makeTempDir();
  try {
    await assert.rejects(
      () => inspectLivePage(mockPage, { overlays: true, projectDir: tmpOut }),
      (err) => err instanceof FormforgeError && err.code === "OVERLAY_CLEANUP_FAILED",
    );
  } finally {
    fs.rmSync(tmpOut, { recursive: true, force: true });
  }
});

test(
  "inspectLivePage handles targeted ambiguity, role/sectionId resolution, clean vs overlay separation, and source read-only invariant in live Chromium",
  { skip: !hasUsableBrowser() },
  async () => {
    const server = await startInspectServer();
    const tmpProject = makeTempDir("formforge-inspect-live-");
    const sourceHtmlPath = path.join(tmpProject, "index.html");
    fs.writeFileSync(sourceHtmlPath, FIXTURE_HTML, "utf8");
    const beforeHash = createHash("sha256").update(fs.readFileSync(sourceHtmlPath)).digest("hex");

    let backend = null;
    try {
      backend = await createBrowserBackend({ url: server.baseUrl, backend: "cdp" });
      const page = await backend.openPage();
      await page.navigate(`${server.baseUrl}/landing`);
      await page.setViewport({ width: 1440, height: 900 });

      // 1. Ambiguous CSS selector (>1 match without allowMultiple) MUST fail explicitly
      await assert.rejects(
        () => inspectLivePage(page, { selector: ".card" }),
        (err) =>
          err instanceof FormforgeError &&
          err.code === "AMBIGUOUS_TARGET" &&
          err.exitCode === EXIT_CODES.BAD_ARGS &&
          err.details.matchCount === 2,
      );

      // 2. Ambiguous role without accessibleName MUST fail explicitly
      await assert.rejects(
        () => inspectLivePage(page, { role: "button" }),
        (err) =>
          err instanceof FormforgeError &&
          err.code === "AMBIGUOUS_TARGET" &&
          err.exitCode === EXIT_CODES.BAD_ARGS &&
          err.details.matchCount === 3,
      );

      // 3. Non-existent target MUST fail explicitly
      await assert.rejects(
        () => inspectLivePage(page, { selector: "#does-not-exist" }),
        (err) =>
          err instanceof FormforgeError &&
          err.code === "TARGET_NOT_FOUND" &&
          err.exitCode === EXIT_CODES.BAD_ARGS,
      );

      // 4. Unambiguous role + accessibleName succeeds
      const btnInspect = await inspectLivePage(page, {
        role: "button",
        accessibleName: "Save",
        route: "/landing",
      });
      assert.equal(btnInspect.target.matchedCount, 1);
      assert.equal(btnInspect.interactionObservations.controls.length, 1);
      assert.equal(btnInspect.interactionObservations.animationDeclarations.length >= 1, true);

      // 5. allowMultiple: true succeeds for .card
      const multiCards = await inspectLivePage(page, {
        selector: ".card",
        allowMultiple: true,
        route: "/landing",
      });
      assert.equal(multiCards.target.matchedCount, 2);

      // 6. sectionId + overlays: true + saveRawInventory: true + multi-viewport
      const heroInspect = await inspectLivePage(page, {
        sectionId: "hero",
        route: "/landing",
        viewports: [1440, 320],
        overlays: true,
        saveRawInventory: true,
        projectDir: tmpProject,
        inspectionId: "inspect-hero-01",
        buildIdentity: "sha-abc123",
        testedRevision: "rev-01",
        verificationTier: VERIFICATION_TIERS.LIVE_CDP,
      });

      assert.equal(heroInspect.inspectionId, "inspect-hero-01");
      assert.equal(heroInspect.verificationTier, VERIFICATION_TIERS.LIVE_CDP);
      assert.equal(heroInspect.buildIdentity, "sha-abc123");
      assert.equal(heroInspect.testedRevision, "rev-01");
      assert.equal(heroInspect.route, "/landing");
      assert.equal(heroInspect.target.sectionId, "hero");
      assert.equal(heroInspect.target.matchedCount, 1);
      assert.equal(heroInspect.viewports.length, 2);
      assert.equal(heroInspect.viewports[0].width, 1440);
      assert.equal(heroInspect.viewports[1].width, 320);

      // Typography, composition, color, media, interaction diagnostics
      assert.ok(heroInspect.typography.samples.length > 0);
      assert.equal(heroInspect.typography.headingHierarchy.skippedLevels.length, 1);
      assert.ok(heroInspect.geometry.composition.length > 0);
      assert.ok(heroInspect.colorObservations.samples.length > 0);
      assert.equal(heroInspect.mediaObservations.length, 2);
      assert.equal(heroInspect.mediaObservations[0].objectFit, "cover");
      assert.equal(heroInspect.mediaObservations[1].broken, true);
      assert.ok(heroInspect.diagnosticIssues.some((i) => i.ruleId === "INSPECT_BROKEN_MEDIA"));
      assert.ok(heroInspect.diagnosticIssues.some((i) => i.ruleId === "INSPECT_SMALL_TARGET"));

      // Never computes numeric beauty/aesthetic scores
      const serialized = JSON.stringify(heroInspect);
      assert.equal(/beautyScore|aestheticScore|designScore/i.test(serialized), false);

      // Overlay vs clean screenshot separation
      assert.equal(heroInspect.annotatedEvidencePointers.length, 2);
      assert.equal(heroInspect.browserEvidencePointers.length, 2);
      assert.ok(heroInspect.annotatedEvidencePointers.every((p) => p.endsWith("-overlay.png")));
      assert.ok(heroInspect.browserEvidencePointers.every((p) => !p.endsWith("-overlay.png")));

      for (let i = 0; i < 2; i += 1) {
        const overlayBytes = fs.readFileSync(path.join(tmpProject, heroInspect.annotatedEvidencePointers[i]));
        const cleanBytes = fs.readFileSync(path.join(tmpProject, heroInspect.browserEvidencePointers[i]));
        assert.deepEqual(Array.from(overlayBytes.subarray(0, 4)), [0x89, 0x50, 0x4e, 0x47]);
        assert.deepEqual(Array.from(cleanBytes.subarray(0, 4)), [0x89, 0x50, 0x4e, 0x47]);
        assert.equal(Buffer.compare(overlayBytes, cleanBytes) !== 0, true);
      }

      // Overlays MUST be completely removed from the live DOM after inspection
      const remainingOverlays = await page.evaluate(
        () => document.querySelectorAll("[data-formforge-overlay]").length,
      );
      assert.equal(remainingOverlays, 0);

      // Raw inventory artifact persisted under .formforge/artifacts/
      assert.ok(heroInspect.artifactPath && fs.existsSync(heroInspect.artifactPath));
      const rawArtifact = JSON.parse(fs.readFileSync(heroInspect.artifactPath, "utf8"));
      assert.equal(rawArtifact.inspectionId, "inspect-hero-01");
      assert.equal(rawArtifact.rawInventories.length, 2);

      // Full-route mode (`target: null`)
      const fullRoute = await inspectLivePage(page, { target: null, route: "/landing" });
      assert.equal(fullRoute.target, null);
      assert.ok(fullRoute.geometry.targetBoxes[0].boxes.length >= 2);

      // Source read-only invariant
      const afterHash = createHash("sha256").update(fs.readFileSync(sourceHtmlPath)).digest("hex");
      assert.equal(afterHash, beforeHash);

      await page.close();
    } finally {
      if (backend) await backend.close();
      fs.rmSync(tmpProject, { recursive: true, force: true });
      await server.close();
    }
  },
);
