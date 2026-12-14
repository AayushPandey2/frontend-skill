import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { SKILL_ROOT } from "../core/paths.mjs";
import { blockedError } from "../core/errors.mjs";
import { startLoopbackServer } from "./server.mjs";

const require = createRequire(import.meta.url);
const axeSource = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

export function getBrowserCapabilities() {
  const pw = require(path.join(SKILL_ROOT, "node_modules/playwright"));
  const out = {};
  for (const name of ["chromium", "firefox", "webkit"]) {
    try {
      const exe = pw[name].executablePath();
      out[name] = { available: Boolean(exe && fs.existsSync(exe)), executablePath: exe || null };
    } catch {
      out[name] = { available: false, executablePath: null };
    }
  }
  return out;
}

export async function withBrowserSession(serveDir, fn, opts = {}) {
  const pw = require(path.join(SKILL_ROOT, "node_modules/playwright"));
  const engineName = opts.browser || "chromium";
  const caps = getBrowserCapabilities();
  if (!caps[engineName]?.available) {
    throw blockedError(`Required browser '${engineName}' is not installed locally.`, { browser: engineName, caps });
  }

  const server = await startLoopbackServer(serveDir);
  const browser = await pw[engineName].launch({ headless: true });
  try {
    const version = browser.version();
    return await fn({ browser, baseUrl: server.baseUrl, browserName: engineName, browserVersion: version });
  } finally {
    await browser.close().catch(() => {});
    await server.close().catch(() => {});
  }
}

export async function runAxeScan(page) {
  await page.evaluate(axeSource);
  const result = await page.evaluate(() => window.axe.run());
  return (result.violations || []).map((v) => ({
    id: v.id,
    impact: v.impact || "moderate",
    description: v.description,
    nodes: v.nodes?.length || 0,
  }));
}
