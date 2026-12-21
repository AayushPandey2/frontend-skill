import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createBrowserBackend } from "../../skills/formforge/scripts/lib/verify/backend.mjs";
import { verifyRenderedFonts, FONT_AUDIT_STATUS } from "../../skills/formforge/scripts/lib/verify/fonts-cdp.mjs";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TEST_DIR, "../..");
const INTER_WOFF2 = path.join(REPO_ROOT, "skills/formforge/assets/fonts/inter-latin-400-normal.woff2");

const FONTS_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>CDP Rendered Fonts Fixture</title>
  <style>
    @font-face {
      font-family: "Inter";
      src: url("/fonts/inter.woff2") format("woff2");
      font-weight: 400;
      font-style: normal;
      font-display: swap;
    }
    @font-face {
      font-family: "MissingBrandFont";
      src: url("/fonts/missing.woff2") format("woff2");
      font-weight: 400;
    }
    h1 { font-family: "Inter", sans-serif; }
    h2 { font-family: "MissingBrandFont", sans-serif; }
    p { font-family: system-ui, sans-serif; }
  </style>
</head>
<body>
  <main>
    <h1>Loaded Bundled Inter Heading</h1>
    <h2>Missing Required Webfont Subheading</h2>
    <p>Intentional system UI sans body copy.</p>
  </main>
</body>
</html>`;

describe("Live Chromium CDP CSS.getPlatformFontsForNode font verification (alpha.5)", () => {
  it("distinguishes VERIFIED_WEBFONT, MISSING_REQUIRED_WEBFONT, and INTENTIONAL_SYSTEM_FONT via live CDP", async (t) => {
    const fontBytes = fs.readFileSync(INTER_WOFF2);
    const server = http.createServer((req, res) => {
      const p = new URL(req.url, "http://127.0.0.1").pathname;
      if (p === "/fonts/inter.woff2") {
        res.writeHead(200, { "content-type": "font/woff2" });
        res.end(fontBytes);
        return;
      }
      if (p === "/fonts/missing.woff2") {
        res.writeHead(404, { "content-type": "text/plain" });
        res.end("Not found");
        return;
      }
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(FONTS_HTML);
    });

    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const url = `http://127.0.0.1:${server.address().port}`;
    const backend = await createBrowserBackend({ url });

    t.after(async () => {
      await backend.close();
      await new Promise((res) => server.close(res));
    });

    const page = await backend.openPage();
    t.after(async () => page.close());
    await page.navigate(url);
    await page.evaluate(() => document.fonts.ready.then(() => true));

    const res = await verifyRenderedFonts(page, {
      route: "/",
      tags: ["h1", "h2", "p"],
      requiredFonts: ["Inter", "MissingBrandFont"],
    });

    assert.equal(res.cdpAvailable, true);
    assert.equal(res.ok, false);

    const h1 = res.nodes.find((n) => n.tagName === "h1");
    const h2 = res.nodes.find((n) => n.tagName === "h2");
    const p = res.nodes.find((n) => n.tagName === "p");

    assert.equal(h1.classification, FONT_AUDIT_STATUS.VERIFIED_WEBFONT);
    assert.equal(h2.classification, FONT_AUDIT_STATUS.MISSING_REQUIRED_WEBFONT);
    assert.equal(p.classification, FONT_AUDIT_STATUS.INTENTIONAL_SYSTEM_FONT);
  });
});
