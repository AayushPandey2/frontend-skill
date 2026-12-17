import { describe, it } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL, fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");
const require = createRequire(path.join(REPO_ROOT, "skills/formforge/package.json"));
const pw = require("playwright");

const { startStudioServer } = await import(
  pathToFileURL(path.join(REPO_ROOT, "studio/src/server.mjs")).href
);

describe("M12 Formforge Studio", () => {
  it("serves canonical catalog, playground, provenance APIs and renders cleanly in Chromium", async () => {
    const srv = await startStudioServer({ port: 0 });
    try {
      const health = await fetch(`${srv.baseUrl}/api/health`).then((r) => r.json());
      assert.equal(health.ok, true);

      const cat = await fetch(`${srv.baseUrl}/api/catalog`).then((r) => r.json());
      assert.ok(cat.total >= 165);

      const prov = await fetch(`${srv.baseUrl}/api/provenance?id=bg-fine-grid`).then((r) => r.json());
      assert.equal(prov.id, "bg-fine-grid");
      assert.ok(prov.contentHashes.adaptedSha256);

      const missing = await fetch(`${srv.baseUrl}/api/item?id=does-not-exist`);
      assert.equal(missing.status, 404);

      const xssProbe = await fetch(`${srv.baseUrl}/api/catalog?q=${encodeURIComponent("<img src=x onerror=alert(1)>")}`);
      assert.equal(xssProbe.status, 200);
      const rootHtml = await fetch(`${srv.baseUrl}/`).then((r) => r.text());
      assert.equal(rootHtml.includes("grid.innerHTML"), false);

      const browser = await pw.chromium.launch({ headless: true });
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      try {
        await page.goto(srv.baseUrl, { waitUntil: "networkidle" });
        const countText = await page.textContent("#item-count");
        assert.match(countText, /\d+ items/);

        await page.selectOption("#cat-filter", "backgrounds");
        await page.waitForTimeout(100);
        const filteredText = await page.textContent("#item-count");
        assert.notEqual(filteredText, countText);

        await page.click("#toggle-rm");
        const pressed = await page.getAttribute("#toggle-rm", "aria-pressed");
        assert.equal(pressed, "true");
        assert.equal(errors.length, 0);
      } finally {
        await browser.close();
      }
    } finally {
      await srv.close();
    }
  });
});
