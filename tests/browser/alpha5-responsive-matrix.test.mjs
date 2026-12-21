import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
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

const HEALTHY_HTML = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Responsive Clean</title>
<style>body { margin: 0; font-family: system-ui, sans-serif; padding: 16px; color: #111827; background: #fff; } .box { max-width: 100%; }</style>
</head>
<body><main class="box"><h1>Fluid Layout</h1><p>Fits every width cleanly without horizontal overflow.</p></main></body>
</html>`;

const OVERFLOW_HTML = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Responsive Overflow</title>
<style>
  body { margin: 0; font-family: system-ui, sans-serif; color: #111827; background: #fff; }
  .wide-banner { width: 480px; background: #fef3c7; padding: 12px; }
</style>
</head>
<body><main><h1>Fixed Banner Overflow</h1><div class="wide-banner">Forces horizontal scroll at 320px and 390px viewports.</div></main></body>
</html>`;

function serveStatic(html) {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(html);
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      resolve({ server, url: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

describe("Live Chromium responsive matrix & overflow detection (alpha.5)", () => {
  it("tests 4 baseline viewports cleanly on healthy page and 7 viewports with --full-matrix, catching 480px overflow at 320px/390px", async (t) => {
    const tmpClean = fs.mkdtempSync(path.join(os.tmpdir(), "ff-alpha5-resp-ok-"));
    const tmpOverflow = fs.mkdtempSync(path.join(os.tmpdir(), "ff-alpha5-resp-bad-"));
    const s1 = await serveStatic(HEALTHY_HTML);
    const s2 = await serveStatic(OVERFLOW_HTML);

    t.after(async () => {
      await new Promise((r) => s1.server.close(r));
      await new Promise((r) => s2.server.close(r));
      fs.rmSync(tmpClean, { recursive: true, force: true });
      fs.rmSync(tmpOverflow, { recursive: true, force: true });
    });

    const cleanRes = await runNodeAsync(
      [FF_BIN, "verify", "--url", s1.url, "--project", tmpClean],
      { cwd: REPO_ROOT },
    );
    assert.equal(cleanRes.status, 0, cleanRes.stdout);
    const cleanEnv = JSON.parse(cleanRes.stdout.trim());
    const cleanData = cleanEnv.offloaded
      ? JSON.parse(fs.readFileSync(path.resolve(tmpClean, cleanEnv.artifactPath), "utf8"))
      : cleanEnv.data;
    assert.deepEqual(cleanData.coverage.viewportsTested, [320, 390, 768, 1440]);
    assert.equal(cleanData.browserEvidencePointers.length, 4);

    const overflowRes = await runNodeAsync(
      [FF_BIN, "verify", "--url", s2.url, "--full-matrix", "--project", tmpOverflow],
      { cwd: REPO_ROOT },
    );
    assert.equal(overflowRes.status, 1);
    const ovEnv = JSON.parse(overflowRes.stdout.trim());
    const ovData = ovEnv.offloaded
      ? JSON.parse(fs.readFileSync(path.resolve(tmpOverflow, ovEnv.artifactPath), "utf8"))
      : ovEnv.data;
    assert.deepEqual(ovData.coverage.viewportsTested, [320, 360, 390, 768, 1024, 1440, 1920]);
    assert.equal(ovData.browserEvidencePointers.length, 7);

    const overflowIssues = ovData.issues.filter((i) => i.ruleId === "RESPONSIVE_HORIZONTAL_OVERFLOW");
    const overflowWidths = overflowIssues.map((i) => i.viewport?.width).sort((a, b) => a - b);
    assert.deepEqual(overflowWidths, [320, 360, 390]);
  });
});
