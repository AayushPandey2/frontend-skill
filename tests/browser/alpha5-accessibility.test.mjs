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

const A11Y_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Accessibility & Contrast Fixture</title>
  <style>
    body { margin: 20px; background: #ffffff; color: #111827; font-family: sans-serif; font-size: 16px; }
    .good-text { color: #111827; background: #ffffff; }
    .low-contrast { color: #a3a3a3; background: #ffffff; }
    .gradient-bg { color: #111827; background: linear-gradient(90deg, #e0f2fe, #fde68a); padding: 12px; }
  </style>
</head>
<body>
  <main>
    <h1>Accessibility Verification Fixture</h1>
    <p class="good-text">Readable high contrast text paragraph.</p>
    <p class="low-contrast">Low contrast subtle gray paragraph failing AA contrast.</p>
    <p class="gradient-bg">Text placed over CSS linear-gradient background requires pixel sampling.</p>
    <button id="icon-only" type="button" aria-label=""></button>
  </main>
</body>
</html>`;

describe("Live Chromium accessibility, contrast & gradient uncertainty (alpha.5)", () => {
  it("reports normative WCAG AA failures, flags gradient background as INCOMPLETE, and catches empty button labels", async (t) => {
    const tmpProject = fs.mkdtempSync(path.join(os.tmpdir(), "ff-alpha5-a11y-"));
    const server = http.createServer((req, res) => {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(A11Y_HTML);
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const url = `http://127.0.0.1:${server.address().port}`;

    t.after(async () => {
      await new Promise((res) => server.close(res));
      fs.rmSync(tmpProject, { recursive: true, force: true });
    });

    const res = await runNodeAsync(
      [FF_BIN, "verify", "--url", url, "--project", tmpProject, "--screenshots=false"],
      { cwd: REPO_ROOT },
    );
    assert.equal(res.status, 1, `Expected exit 1 on contrast/a11y failures, got ${res.status}: ${res.stdout}`);
    const env = JSON.parse(res.stdout.trim());
    const data = env.offloaded && env.artifactPath
      ? JSON.parse(fs.readFileSync(path.resolve(tmpProject, env.artifactPath), "utf8"))
      : env.data;

    const rules = new Set(data.issues.map((i) => i.ruleId));
    assert.equal(rules.has("WCAG_CONTRAST_FAILURE"), true, `Expected WCAG_CONTRAST_FAILURE in ${[...rules]}`);
    assert.equal(rules.has("CONTRAST_REQUIRES_RENDERED_EVIDENCE"), true, `Expected CONTRAST_REQUIRES_RENDERED_EVIDENCE in ${[...rules]}`);
    assert.equal(rules.has("COPY_MISSING_ACCESSIBLE_LABEL"), true, `Expected COPY_MISSING_ACCESSIBLE_LABEL in ${[...rules]}`);

    const gradientIssue = data.issues.find((i) => i.ruleId === "CONTRAST_REQUIRES_RENDERED_EVIDENCE");
    assert.equal(gradientIssue.status, "INCOMPLETE");
  });
});
