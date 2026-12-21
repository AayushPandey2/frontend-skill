import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";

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

describe("Alpha.6 clean-room Environment A (core-only) & Environment B (live Chromium experiment + apply-patch)", () => {
  it("Environment A: non-browser commands work without Chrome, browser experimentation/patch-verify fail honestly exit 3, zero node_modules", (t) => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "ff-a6-enva-"));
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
      assert.equal(included.has(req), true, `Missing required file in alpha.6 tarball: ${req}`);
    }
    assert.equal([...included].some((p) => p.includes("node_modules") || p.includes(".alpha6-evidence") || p.includes(".alpha7-evidence")), false);
    assert.equal(included.has("scripts/lib/handoff/queue.mjs"), true);

    const untar = spawnSync("tar", ["-xzf", path.join(distDir, manifest.tarball.filename), "-C", installDir], { encoding: "utf8" });
    assert.equal(untar.status, 0);

    const skillDir = path.join(installDir, "formforge-skill");
    const ffBin = path.join(skillDir, "scripts/ff.mjs");
    const before = snapshotSha(skillDir);

    fs.writeFileSync(path.join(projDir, "index.html"), "<!doctype html><html lang='en'><body><main id='hero'><h1>Core Clean</h1><img src='ok.png' alt='Clean'></main></body></html>");
    fs.writeFileSync(path.join(projDir, "styles.css"), "#hero { gap: 1rem; }\n");

    const inspectBlocked = spawnSync(
      process.execPath,
      [ffBin, "verify", "--url", "http://127.0.0.1:4321", "--inspect", "--project", projDir],
      { cwd: projDir, encoding: "utf8", env: { PATH: "", HOME: emptyHome } },
    );
    assert.equal(inspectBlocked.status, 3);
    assert.equal(JSON.parse(inspectBlocked.stdout.trim()).data.error.code, "ENVIRONMENT_BLOCKED");

    const cssSha = createHash("sha256").update(fs.readFileSync(path.join(projDir, "styles.css"))).digest("hex");
    const propPath = path.join(projDir, "proposal.json");
    fs.writeFileSync(
      propPath,
      JSON.stringify({
        schemaVersion: "1.0.0",
        patchId: "enva-patch",
        experimentId: "exp",
        variantId: "v1",
        projectDir: projDir,
        patchability: "DIRECT_CSS",
        creativeObjective: "Adjust gap",
        targets: [{ path: "styles.css", baseRevisionSha256: cssSha, edits: [{ expectedOriginal: "gap: 1rem;", replacement: "gap: 2rem;", selectorContext: "#hero" }] }],
      }),
    );

    const applyBlocked = spawnSync(
      process.execPath,
      [ffBin, "handoff", "apply-patch", propPath, "--url", "http://127.0.0.1:4321", "--project", projDir],
      { cwd: projDir, encoding: "utf8", env: { PATH: "", HOME: emptyHome } },
    );
    assert.equal(applyBlocked.status, 3, applyBlocked.stdout);
    // Original source bytes restored cleanly when browser verification is blocked!
    assert.match(fs.readFileSync(path.join(projDir, "styles.css"), "utf8"), /gap: 1rem;/);
    assert.deepEqual(snapshotSha(skillDir), before);
  });

  it("Environment B: extracted clean-room tarball + host Chromium executes inspect, experiment + contact sheet, export-patch, and apply-patch cleanly with immutable skill tree", async (t) => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "ff-a6-envb-"));
    const distDir = path.join(tmpRoot, "dist");
    const installDir = path.join(tmpRoot, "installed");
    const projDir = path.join(tmpRoot, "project");
    fs.mkdirSync(installDir, { recursive: true });
    fs.mkdirSync(projDir, { recursive: true });

    const heroCssPath = path.join(projDir, "hero.css");
    const indexHtmlPath = path.join(projDir, "index.html");
    fs.writeFileSync(heroCssPath, "#hero { gap: 16px; color: #111827; }\n");
    fs.writeFileSync(
      indexHtmlPath,
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Env B</title><link rel="stylesheet" href="/hero.css"></head><body style="margin:0;background:#fff;"><main id="hero" style="display:grid;"><h1>Env B Clean</h1><p>Tarball verified site.</p></main></body></html>`,
    );

    const server = http.createServer((req, res) => {
      const p = new URL(req.url, "http://127.0.0.1").pathname;
      const disk = p === "/" ? indexHtmlPath : path.join(projDir, p.replace(/^\/+/, ""));
      if (!fs.existsSync(disk)) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.writeHead(200, { "content-type": disk.endsWith(".css") ? "text/css" : "text/html" });
      res.end(fs.readFileSync(disk));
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

    const expPath = path.join(projDir, "exp.json");
    fs.writeFileSync(
      expPath,
      JSON.stringify({
        schemaVersion: "1.0.0",
        experimentId: "envb-gap",
        route: "/",
        target: { selector: "#hero" },
        objective: "Widen hero spacing",
        viewports: [1440, 768, 320],
        maxVariants: 1,
        variants: [{ id: "v1", changes: [{ kind: "css", selector: "#hero", property: "gap", value: "32px" }] }],
      }),
    );

    const expRes = await runNodeAsync([ffBin, "verify", "--url", url, "--experiment", expPath, "--export-patch", "v1", "--project", projDir], { cwd: projDir });
    assert.equal(expRes.status, 0, expRes.stdout);
    const expEnv = JSON.parse(expRes.stdout.trim());
    const expData = expEnv.offloaded ? JSON.parse(fs.readFileSync(expEnv.artifactPath, "utf8")) : expEnv.data;
    assert.equal(expData.revertAllClean, true);
    assert.ok(expData.contactSheetPath && fs.existsSync(expData.contactSheetPath));

    const applyRes = await runNodeAsync([ffBin, "handoff", "apply-patch", expData.patchProposalPath, "--url", url, "--project", projDir], { cwd: projDir });
    assert.equal(applyRes.status, 0, applyRes.stdout);
    const applyEnv = JSON.parse(applyRes.stdout.trim());
    const applyData = applyEnv.offloaded ? JSON.parse(fs.readFileSync(applyEnv.artifactPath, "utf8")) : applyEnv.data;
    assert.equal(applyData.status, "COMMITTED");
    assert.match(fs.readFileSync(heroCssPath, "utf8"), /gap:\s*32px;/);
    assert.deepEqual(snapshotSha(skillDir), before);

    const smoke = await runInstallSmoke();
    assert.equal(smoke.ok, true, JSON.stringify(smoke.errors));
  });
});
