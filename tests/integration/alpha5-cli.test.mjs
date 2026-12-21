import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

function runFfAsync(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [FF_BIN, ...args], { cwd: REPO_ROOT, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => { stdout += d; });
    child.stderr.on("data", (d) => { stderr += d; });
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

import { validateEnvelope } from "../../skills/formforge/scripts/lib/core/schema.mjs";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TEST_DIR, "../..");
const FF_BIN = path.join(REPO_ROOT, "skills/formforge/scripts/ff.mjs");

function runFf(args) {
  return spawnSync(process.execPath, [FF_BIN, ...args], {
    cwd: REPO_ROOT,
    encoding: "utf8",
  });
}

function parseEnvelope(res) {
  const lines = (res.stdout || "").trim().split("\n").filter(Boolean);
  assert.equal(lines.length, 1, `Expected single JSON line on stdout, got:\n${res.stdout}\nstderr:\n${res.stderr}`);
  const env = JSON.parse(lines[0]);
  const check = validateEnvelope(env);
  assert.equal(check.valid, true, `Envelope invalid: ${JSON.stringify(check.errors)}`);
  assert.equal(env.exitCode, res.status);
  return env;
}

describe("Formforge v6.0.0-alpha.5 CLI integration & negative paths", () => {
  it("supports --static-only + --sarif without browser launch", (t) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ff-a5-static-"));
    t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
    fs.writeFileSync(
      path.join(tmp, "index.html"),
      "<!doctype html><html lang='en'><body><main><h1>Clean Static Site</h1><img src='a.png' alt='Logo'></main></body></html>",
    );

    const okRes = runFf(["verify", "--static-only", "--project", tmp, "--sarif"]);
    assert.equal(okRes.status, 0);
    const okEnv = parseEnvelope(okRes);
    assert.equal(okEnv.data.verificationTier, "static-only");
    assert.ok(okEnv.data.sarifPath && fs.existsSync(okEnv.data.sarifPath));

    // Add missing alt and #ff-log glue -> exit 1 + SARIF findings
    fs.writeFileSync(
      path.join(tmp, "bad.html"),
      "<!doctype html><html><body><img src='x.png'><script>document.getElementById('ff-log');</script></body></html>",
    );
    const failRes = runFf(["verify", "--static-only", "--project", tmp, "--sarif"]);
    assert.equal(failRes.status, 1);
    const failEnv = parseEnvelope(failRes);
    assert.equal(failEnv.ok, false);
    const ruleIds = new Set(failEnv.data.issues.map((i) => i.ruleId));
    assert.equal(ruleIds.has("REF-002"), true);
    assert.equal(ruleIds.has("A11Y-001"), true);
  });

  it("supports --dir degraded-file-url when index.html exists and exits 3 when missing", (t) => {
    const tmpOk = fs.mkdtempSync(path.join(os.tmpdir(), "ff-a5-dir-ok-"));
    const tmpMissing = fs.mkdtempSync(path.join(os.tmpdir(), "ff-a5-dir-miss-"));
    t.after(() => {
      fs.rmSync(tmpOk, { recursive: true, force: true });
      fs.rmSync(tmpMissing, { recursive: true, force: true });
    });

    fs.writeFileSync(
      path.join(tmpOk, "index.html"),
      "<!doctype html><html lang='en'><head><title>File Target</title></head><body><main><h1>File Target</h1><p>Static HTML copy.</p></main></body></html>",
    );
    const dirRes = runFf(["verify", "--dir", tmpOk, "--screenshots=false"]);
    assert.equal(dirRes.status, 0);
    const dirEnv = parseEnvelope(dirRes);
    const dirData = dirEnv.offloaded
      ? JSON.parse(fs.readFileSync(path.resolve(tmpOk, dirEnv.artifactPath), "utf8"))
      : dirEnv.data;
    assert.equal(dirData.verificationTier, "degraded-file-url");
    assert.equal(dirData.transportDegraded, true);
    assert.ok(dirData.limitations.length > 0);

    // Directory without index.html must return ENVIRONMENT_BLOCKED exit 3 honestly
    fs.writeFileSync(path.join(tmpMissing, "package.json"), JSON.stringify({ name: "vite-app" }));
    const blockedRes = runFf(["verify", "--dir", tmpMissing]);
    assert.equal(blockedRes.status, 3);
    const blockedEnv = parseEnvelope(blockedRes);
    assert.equal(blockedEnv.data.error.code, "ENVIRONMENT_BLOCKED");
  });

  it("returns exit 3 MISSING_SESSION for handoff status without session and exit 2 BAD_ARGS for missing handoff subcommand", () => {
    const missingSub = runFf(["handoff"]);
    assert.equal(missingSub.status, 2);
    const mEnv = parseEnvelope(missingSub);
    assert.equal(mEnv.data.error.code, "BAD_ARGS");

    const handoff = runFf(["handoff", "status", "--project", os.tmpdir()]);
    assert.equal(handoff.status, 3);
    const hEnv = parseEnvelope(handoff);
    assert.equal(hEnv.data.error.code, "MISSING_SESSION");
  });

  it("returns BAD_ARGS exit 2 for conflicting flags or invalid inputs and exit 3 for unreachable server", async (t) => {
    for (const args of [
      ["verify"],
      ["verify", "--static-only", "--url", "http://127.0.0.1:3000"],
      ["verify", "--url", "not-a-url"],
      ["verify", "--url", "ftp://127.0.0.1/file"],
      ["verify", "--dir", "/nonexistent/path/ff-verify"],
    ]) {
      const res = runFf(args);
      assert.equal(res.status, 2, `Expected exit 2 for ${args.join(" ")}: ${res.stdout}`);
      const env = parseEnvelope(res);
      assert.equal(env.data.error.code, "BAD_ARGS");
    }

    // Bind & close an ephemeral port to guarantee connection refused
    const srv = net.createServer();
    await new Promise((r) => srv.listen(0, "127.0.0.1", r));
    const closedPort = srv.address().port;
    await new Promise((r) => srv.close(r));

    const unreachable = runFf(["verify", "--url", `http://127.0.0.1:${closedPort}`]);
    assert.equal(unreachable.status, 3, `Expected exit 3 on closed loopback port, got ${unreachable.status}: ${unreachable.stdout}`);
    const uEnv = parseEnvelope(unreachable);
    assert.equal(uEnv.data.error.code, "ENVIRONMENT_BLOCKED");
  });

  it("offloads payloads exceeding 6144 bytes to .formforge/artifacts while keeping inline summary compact", async (t) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ff-a5-offload-"));
    const items = Array.from({ length: 18 }, (_, i) => `<section><h2>Card ${i + 1}</h2><p>Operational metric ${i + 1}.</p></section>`).join("");
    const html = `<!doctype html><html lang='en'><head><title>Large Verified Site</title></head><body><main><h1>Offload Test</h1>${items}</main></body></html>`;
    const server = http.createServer((req, res) => {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(html);
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const url = `http://127.0.0.1:${server.address().port}`;
    t.after(async () => {
      await new Promise((r) => server.close(r));
      fs.rmSync(tmp, { recursive: true, force: true });
    });

    const res = await runFfAsync(["verify", "--url", url, "--routes", "/,/a,/b,/c,/d", "--project", tmp]);
    assert.equal(res.status, 0, res.stdout);
    const env = parseEnvelope(res);
    assert.equal(env.offloaded, true);
    assert.ok(env.artifactPath && env.artifactPath.includes(".formforge/artifacts/verify-"));
    assert.equal(env.data.summary, true);
    assert.equal(env.data.command, "verify");
    assert.ok(fs.existsSync(path.resolve(tmp, env.artifactPath)));
  });
});
