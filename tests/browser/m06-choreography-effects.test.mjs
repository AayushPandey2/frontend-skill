import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";

import { SKILL_ROOT, CATALOG_ROOT } from "../../skills/formforge/scripts/lib/core/paths.mjs";
import { evaluateMotionBudget } from "../../skills/formforge/scripts/lib/choreography/budgets.mjs";
import { buildMotionTimeline } from "../../skills/formforge/scripts/lib/choreography/timeline.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require(path.join(SKILL_ROOT, "node_modules/playwright"));

test("motion budget enforces static-family cap on expressive builds and exempts quiet builds", () => {
  const fourStatic = [1, 2, 3, 4].map((i) => ({
    id: `c-${i}`,
    category: "components",
    family: `fam-${i}`,
    motionClass: "static",
    resourceCost: { webglContexts: 0 },
  }));
  const exp = evaluateMotionBudget({ motionProfile: "expressive" }, fourStatic);
  assert.equal(exp.staticLimitExceeded, true);
  assert.equal(exp.withinBudget, false);

  const quiet = evaluateMotionBudget({ motionProfile: "quiet" }, fourStatic);
  assert.equal(quiet.staticLimitExceeded, false);
  assert.equal(quiet.withinBudget, true);

  const tl = buildMotionTimeline({ runId: "r1", motionProfile: "expressive" }, { motionPersonality: "precise-mechanical" }, fourStatic);
  assert.equal(tl.events.length, 4);
});

test("new creative catalog demos pass interactive and reduced-motion browser checks", async (t) => {
  const mime = { ".html": "text/html", ".css": "text/css", ".mjs": "text/javascript", ".js": "text/javascript", ".json": "application/json" };
  const server = http.createServer((req, res) => {
    const clean = (req.url || "/").split("?")[0].replace(/^\/+/, "");
    const full = path.resolve(CATALOG_ROOT, clean);
    if (!full.startsWith(CATALOG_ROOT) || !fs.existsSync(full)) {
      res.writeHead(404).end("Not found");
      return;
    }
    res.writeHead(200, { "content-type": mime[path.extname(full)] || "text/plain" });
    fs.createReadStream(full).pipe(res);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: true });
  t.after(async () => {
    await browser.close();
    await new Promise((r) => server.close(r));
  });

  // 1. Command palette keyboard & Escape
  const p1 = await browser.newPage();
  await p1.goto(`${baseUrl}/components/creative/cmp-command-palette/demo/index.html`);
  await p1.click(".ff-cmd-open");
  assert.equal(await p1.locator(".ff-cmd-panel").isVisible(), true);
  await p1.fill(".ff-cmd-input", "audit");
  assert.equal(await p1.locator("[role=option]:visible").count(), 1);
  await p1.keyboard.press("Escape");
  assert.equal(await p1.locator(".ff-cmd-panel").isVisible(), false);
  await p1.close();

  // 2. Pricing configurator live calculation
  const p2 = await browser.newPage();
  await p2.goto(`${baseUrl}/components/creative/cmp-pricing-configurator/demo/index.html`);
  await p2.click("[data-ff-trigger]");
  const txt = await p2.locator("[data-ff-total]").innerText();
  assert.match(txt, /\$100 \/ month/);
  await p2.close();

  // 3. Orbital canvas effect non-empty output & reduced motion
  const p3 = await browser.newPage();
  await p3.emulateMedia({ reducedMotion: "reduce" });
  await p3.goto(`${baseUrl}/effects/fx-orbital-mesh-canvas/demo/index.html`);
  const nonZeroPixels = await p3.evaluate(() => {
    const c = document.querySelector("canvas");
    const ctx = c.getContext("2d");
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    let count = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) count++;
    return count;
  });
  assert.ok(nonZeroPixels > 50, `Expected drawn canvas pixels, got ${nonZeroPixels}`);
  await p3.close();

  // 4. Accessible bar chart
  const p4 = await browser.newPage();
  await p4.goto(`${baseUrl}/data-visualization/dv-accessible-bar-metric/demo/index.html`);
  assert.equal(await p4.locator("figure[data-diagram] svg rect").count(), 2);
  assert.equal(await p4.locator("figure[data-diagram] table tbody tr").count(), 2);
  await p4.close();
});
