import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { createRequire } from "node:module";
const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const mime = {
  html: "text/html; charset=utf-8",
  css: "text/css",
  js: "text/javascript",
  mjs: "text/javascript",
  json: "application/json",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
  woff2: "font/woff2",
};
export async function serve(dir) {
  const root = fs.realpathSync(dir);
  const server = http.createServer((req, res) => {
    try {
      let file = path.join(root, decodeURIComponent(req.url.split("?")[0]));
      if (fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
      file = fs.realpathSync(file);
      if (!file.startsWith(root + path.sep) || !fs.statSync(file).isFile())
        throw Error();
      res.writeHead(200, {
        "Content-Type":
          mime[path.extname(file).slice(1)] || "application/octet-stream",
      });
      fs.createReadStream(file).pipe(res);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((ok, fail) =>
    server.on("error", fail).listen(0, "127.0.0.1", ok),
  );
  return { server, baseUrl: "http://127.0.0.1:" + server.address().port };
}
export async function session(dir, run) {
  const { server, baseUrl } = await serve(dir);
  let browser;
  try {
    browser = await chromium.launch();
    return await run(browser, baseUrl);
  } finally {
    await browser?.close();
    server.close();
  }
}
export async function accessibility(page) {
  await page.addScriptTag({ path: axe });
  return page.evaluate(async () =>
    (await window.axe.run()).violations.map((x) => ({
      id: x.id,
      impact: x.impact,
      targets: x.nodes.map((n) => n.target),
    })),
  );
}
