import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

import {
  createBrowserBackend,
  runBrowserExperiment,
} from "../../skills/formforge/scripts/lib/verify/backend.mjs";
import { compareScreenshotsMad } from "../../skills/formforge/scripts/lib/verify/contact-sheet.mjs";

describe("Alpha.6 Chromium experiment-to-source MAD parity verification", () => {
  it("achieves MAD=0.0 on deterministic baseline and MAD=0.0/<=3.0 when persisted source reproduces temporary variant", async (t) => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-a6-parity-"));
    let activeCss = "#hero h1 { font-size: 32px; color: #111827; } body { margin: 0; font-family: system-ui, sans-serif; background: #fff; }";

    const server = http.createServer((req, res) => {
      const p = new URL(req.url, "http://127.0.0.1").pathname;
      if (p === "/style.css") {
        res.writeHead(200, { "content-type": "text/css; charset=utf-8" });
        res.end(activeCss);
        return;
      }
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end("<!doctype html><html><head><link rel='stylesheet' href='/style.css'></head><body><main id='hero'><h1>Parity Title</h1></main></body></html>");
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const url = `http://127.0.0.1:${server.address().port}`;
    const backend = await createBrowserBackend({ url, projectDir: tmpDir });
    const page = await backend.openPage();

    t.after(async () => {
      await page.close();
      await backend.close();
      await new Promise((r) => server.close(r));
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    await page.navigate(url);
    const exp = {
      schemaVersion: "1.0.0",
      experimentId: "parity-check",
      route: "/",
      target: { selector: "#hero" },
      objective: "Increase hero headline to 48px matching persisted CSS parity",
      viewports: [1440, 768, 320],
      maxVariants: 1,
      variants: [
        {
          id: "var-48",
          description: "48px display headline",
          changes: [{ kind: "css", selector: "#hero h1", property: "font-size", value: "48px" }],
        },
      ],
    };

    const expRes = await runBrowserExperiment(page, exp, {
      baseUrl: url,
      projectDir: tmpDir,
      verificationTier: backend.verificationTier,
      probeFunctional: false,
      checkAccessibility: false,
    });
    assert.equal(expRes.revertAllClean, true);

    // Simulate persisted source change taking effect and reloading cleanly
    activeCss = "#hero h1 { font-size: 48px; color: #111827; } body { margin: 0; font-family: system-ui, sans-serif; background: #fff; }";
    await page.navigate(url);

    for (const vp of [
      { width: 1440, height: 900 },
      { width: 768, height: 1024 },
      { width: 320, height: 568 },
    ]) {
      await page.setViewport({ ...vp, deviceScaleFactor: 1 });
      const postShot = path.join(tmpDir, `post-${vp.width}.png`);
      await page.captureScreenshot(postShot);
      const varShot = expRes.variants[0].screenshots.find((s) => s.width === vp.width).path;
      const cmp = await compareScreenshotsMad(page, varShot, postShot, { threshold: 3.0 });
      assert.equal(cmp.comparable, true);
      assert.equal(cmp.mad, 0, `Expected deterministic MAD=0.0 at ${vp.width}px, got ${cmp.mad}`);
      assert.equal(cmp.parityPassed, true);
    }

    // Reverted/wrong size must exceed MAD threshold relative to persisted 48px shot
    const baseShot1440 = expRes.baselineEvidence.screenshots.find((s) => s.width === 1440).path;
    const varShot1440 = expRes.variants[0].screenshots.find((s) => s.width === 1440).path;
    const mismatchCmp = await compareScreenshotsMad(page, baseShot1440, varShot1440, { threshold: 0.0 });
    assert.ok(mismatchCmp.mad > 0, "Expected non-zero MAD between 32px baseline and 48px variant");
  });
});
