import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

function runNodeAsync(args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { ...opts, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => { stdout += d; });
    child.stderr.on("data", (d) => { stderr += d; });
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TEST_DIR, "../..");
const FF_BIN = path.join(REPO_ROOT, "skills/formforge/scripts/ff.mjs");

const ROUTES = {
  "/": "Meridian Ops Home",
  "/overview": "System Overview",
  "/incidents": "Active Incidents",
  "/services": "Service Catalog",
  "/deployments": "Recent Deployments",
  "/deployments/1": "Deployment 1",
  "/deployments/2": "Deployment 2",
  "/settings": "Workspace Settings",
  "/billing": "Usage & Invoices",
  "/docs": "Operations Manual",
};

function renderPage(routePath, title) {
  const navLinks = Object.keys(ROUTES)
    .map((r) => `<a href="${r}">${ROUTES[r]}</a>`)
    .join(" ");
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><title>${title}</title>
<style>
  body { margin: 0; font-family: system-ui, sans-serif; color: #111827; background: #ffffff; line-height: 1.5; }
  header { padding: 12px 20px; border-bottom: 1px solid #e5e7eb; display: flex; flex-wrap: wrap; gap: 10px; }
  main { padding: 24px 20px; max-width: 960px; }
  a, button { color: #1d4ed8; min-height: 44px; padding: 8px 12px; display: inline-flex; align-items: center; }
</style></head>
<body>
  <header><nav aria-label="Primary">${navLinks}</nav></header>
  <main data-required-section="true">
    <h1>${title}</h1>
    <p>Deterministic telemetry route ${routePath} for Meridian Operations verification.</p>
  </main>
</body>
</html>`;
}

function hashDirectory(rootDir) {
  const out = {};
  for (const name of fs.readdirSync(rootDir).sort()) {
    const p = path.join(rootDir, name);
    const st = fs.statSync(p);
    if (st.isFile()) {
      out[name] = createHash("sha256").update(fs.readFileSync(p)).digest("hex");
    }
  }
  return out;
}

describe("Live Chromium 10-route Meridian Ops benchmark (alpha.5)", () => {
  it("enforces --max-routes 8, populates untestedRoutes, writes SARIF + PNG screenshots, and never mutates source files", async (t) => {
    const appDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-alpha5-multiroute-"));
    const appMarkerPath = path.join(appDir, "index.html");
    fs.writeFileSync(appMarkerPath, renderPage("/", ROUTES["/"]));
    const hashesBefore = hashDirectory(appDir);

    const server = http.createServer((req, res) => {
      const p = new URL(req.url, "http://127.0.0.1").pathname;
      const title = ROUTES[p] || "Not Found";
      res.writeHead(ROUTES[p] ? 200 : 404, { "content-type": "text/html; charset=utf-8" });
      res.end(renderPage(p, title));
    });

    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    t.after(async () => {
      await new Promise((res) => server.close(res));
      fs.rmSync(appDir, { recursive: true, force: true });
    });

    const res = await runNodeAsync(
      [FF_BIN, "verify", "--url", baseUrl, "--max-routes", "8", "--project", appDir, "--sarif"],
      { cwd: REPO_ROOT },
    );

    assert.equal(res.status, 0, `Expected ff verify exit 0, got ${res.status}: ${res.stdout}\n${res.stderr}`);
    const env = JSON.parse(res.stdout.trim());
    assert.equal(env.schemaVersion, "1.1.0");
    assert.equal(env.ok, true);
    assert.equal(env.command, "verify");

    const fullData = env.offloaded && env.artifactPath
      ? JSON.parse(fs.readFileSync(path.resolve(appDir, env.artifactPath), "utf8"))
      : env.data;

    assert.equal(fullData.verificationTier, "live-cdp");
    assert.equal(fullData.transportDegraded, false);
    assert.ok(fullData.routesDiscovered.length >= 10, `Expected >= 10 discovered routes, got ${fullData.routesDiscovered.length}`);
    assert.equal(fullData.routesTested.length, 8, `Expected exactly 8 tested routes, got ${fullData.routesTested.length}`);
    assert.ok(fullData.untestedRoutes.length >= 2, `Expected >= 2 untested routes, got ${fullData.untestedRoutes.length}`);
    assert.ok(fullData.browserEvidencePointers.length > 0, "Expected browser PNG screenshots");

    const firstShot = path.resolve(appDir, fullData.browserEvidencePointers[0]);
    assert.equal(fs.existsSync(firstShot), true, `Missing screenshot at ${firstShot}`);
    const pngMagic = fs.readFileSync(firstShot).subarray(0, 4);
    assert.deepEqual([...pngMagic], [0x89, 0x50, 0x4e, 0x47], "Screenshot must have valid PNG magic bytes");

    assert.ok(fullData.sarifPath && fs.existsSync(fullData.sarifPath), "Expected SARIF file on disk");
    const sarif = JSON.parse(fs.readFileSync(fullData.sarifPath, "utf8"));
    assert.equal(sarif.version, "2.1.0");
    assert.ok(Array.isArray(sarif.runs) && sarif.runs.length === 1);

    // Ensure source files outside .formforge/ were completely unmodified
    const hashesAfter = hashDirectory(appDir);
    assert.deepEqual(hashesAfter, hashesBefore, "ff verify must not modify source files");
  });
});
