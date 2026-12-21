import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";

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

import { DIST_SCHEMA_VERSION, REQUIRED_PORTABLE_FILES, buildDistribution } from "../../tools/build-distribution.mjs";
import { runInstallSmoke } from "../../tools/install-smoke.mjs";

function snapshotSha(rootDir) {
  const map = {};
  function walk(dir) {
    for (const entry of fs.readdirSync(dir).sort()) {
      const full = path.join(dir, entry);
      const st = fs.statSync(full);
      if (st.isDirectory()) walk(full);
      else if (st.isFile()) {
        map[path.relative(rootDir, full)] = createHash("sha256").update(fs.readFileSync(full)).digest("hex");
      }
    }
  }
  walk(rootDir);
  return map;
}

describe("Formforge v6.0.0-alpha.5 distribution & clean-room Env A / Env B smoke", () => {
  it("Environment A (zero optional deps, no Chrome): packages 31 canonical V3.1 modules (+core/errors), passes static-only, blocks live browser honestly", async (t) => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "ff-a5-enva-"));
    t.after(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));

    const distDir = path.join(tmpRoot, "dist");
    const installDir = path.join(tmpRoot, "installed");
    const projDir = path.join(tmpRoot, "project");
    const emptyHome = path.join(tmpRoot, "empty-home");
    fs.mkdirSync(installDir, { recursive: true });
    fs.mkdirSync(projDir, { recursive: true });
    fs.mkdirSync(emptyHome, { recursive: true });

    const manifest = buildDistribution({ outDir: distDir, createTarball: true });
    assert.equal(manifest.schemaVersion, "6.0.0-rc.1");
    assert.equal(DIST_SCHEMA_VERSION, "6.0.0-rc.1");

    const included = new Set(manifest.files.map((f) => f.path));
    for (const req of REQUIRED_PORTABLE_FILES) {
      assert.equal(included.has(req), true, `Missing required file: ${req}`);
    }
    assert.equal(included.has("scripts/lib/verify/contact-sheet.mjs"), true);
    assert.equal(included.has("scripts/lib/handoff/recovery.mjs"), true);
    assert.equal([...included].some((p) => p.includes("node_modules") || p.startsWith(".alpha")), false);

    const tarball = path.join(distDir, manifest.tarball.filename);
    const untar = spawnSync("tar", ["-xzf", tarball, "-C", installDir], { encoding: "utf8" });
    assert.equal(untar.status, 0);

    const skillDir = path.join(installDir, "formforge-skill");
    const ffBin = path.join(skillDir, "scripts/ff.mjs");
    const before = snapshotSha(skillDir);

    fs.writeFileSync(
      path.join(projDir, "index.html"),
      "<!doctype html><html lang='en'><body><main><h1>Clean Env A</h1><img src='ok.png' alt='Clean'></main></body></html>",
    );

    const staticRes = spawnSync(
      process.execPath,
      [ffBin, "verify", "--static-only", "--project", projDir, "--sarif"],
      {
        cwd: projDir,
        encoding: "utf8",
        env: { PATH: "", HOME: emptyHome },
      },
    );
    assert.equal(staticRes.status, 0, staticRes.stdout);
    const staticEnv = JSON.parse(staticRes.stdout.trim());
    assert.equal(staticEnv.data.verificationTier, "static-only");

    // Live verify in Env A (no Chrome/Playwright in isolated PATH/HOME) must fail honestly with exit 3
    const blockedRes = spawnSync(
      process.execPath,
      [ffBin, "verify", "--url", "http://127.0.0.1:4321", "--project", projDir],
      {
        cwd: projDir,
        encoding: "utf8",
        env: { PATH: "", HOME: emptyHome },
      },
    );
    assert.equal(blockedRes.status, 3, `Expected exit 3 when Chrome absent, got ${blockedRes.status}: ${blockedRes.stdout}`);
    const blockedEnv = JSON.parse(blockedRes.stdout.trim());
    assert.equal(blockedEnv.data.error.code, "ENVIRONMENT_BLOCKED");

    const after = snapshotSha(skillDir);
    assert.deepEqual(after, before, "Installed skill tree must remain strictly immutable");
  });

  it("Environment B (installed clean-room tarball + host Chromium) passes live browser ff verify and standard install-smoke", async (t) => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "ff-a5-envb-"));
    const distDir = path.join(tmpRoot, "dist");
    const installDir = path.join(tmpRoot, "installed");
    const projDir = path.join(tmpRoot, "project");
    fs.mkdirSync(installDir, { recursive: true });
    fs.mkdirSync(projDir, { recursive: true });

    const server = http.createServer((req, res) => {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end("<!doctype html><html lang='en'><head><title>Env B App</title></head><body><main><h1>Env B Live App</h1><button id='go' type='button'>Ping</button><span id='out' role='status'></span></main><script>document.getElementById('go').onclick=()=>{document.getElementById('out').textContent='Pong';};</script></body></html>");
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const url = `http://127.0.0.1:${server.address().port}`;

    t.after(async () => {
      await new Promise((r) => server.close(r));
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    });

    const manifest = buildDistribution({ outDir: distDir, createTarball: true });
    const untar = spawnSync("tar", ["-xzf", path.join(distDir, manifest.tarball.filename), "-C", installDir], { encoding: "utf8" });
    assert.equal(untar.status, 0);

    const skillDir = path.join(installDir, "formforge-skill");
    const ffBin = path.join(skillDir, "scripts/ff.mjs");
    const before = snapshotSha(skillDir);

    const liveRes = await runNodeAsync(
      [ffBin, "verify", "--url", url, "--project", projDir, "--sarif"],
      { cwd: projDir },
    );
    assert.equal(liveRes.status, 0, `Expected live verify exit 0, got ${liveRes.status}: ${liveRes.stdout}\n${liveRes.stderr}`);
    const env = JSON.parse(liveRes.stdout.trim());
    const data = env.offloaded
      ? JSON.parse(fs.readFileSync(path.resolve(projDir, env.artifactPath), "utf8"))
      : env.data;
    assert.equal(data.verificationTier, "live-cdp");
    assert.ok(data.browserEvidencePointers.length > 0);
    assert.ok(data.sarifPath && fs.existsSync(data.sarifPath));
    assert.deepEqual(snapshotSha(skillDir), before);

    const smoke = await runInstallSmoke();
    assert.equal(smoke.ok, true, `runInstallSmoke failed: ${JSON.stringify(smoke.errors)}`);
    assert.equal(smoke.milestone, "v6.0.0-rc.1");
  });
});
