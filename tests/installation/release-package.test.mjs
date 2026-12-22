/**
 * Reproducible packaging, integrity/privacy scan,
 * and exact-artifact end-to-end real-Chromium workflow verification.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { buildDistribution } from "../../tools/build-distribution.mjs";

function sha256File(p) {
  return createHash("sha256").update(fs.readFileSync(p)).digest("hex");
}

function makeTmp(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function hashTree(rootDir) {
  const rows = [];
  const walk = (d) => {
    for (const ent of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(d, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.isFile()) rows.push(`${path.relative(rootDir, full)}:${sha256File(full)}`);
    }
  };
  walk(rootDir);
  return rows.join("\n");
}

function startStaticServer(rootDir) {
  const resolvedRoot = fs.realpathSync(rootDir);
  const mime = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8" };
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqPath = (req.url || "/").split("?")[0];
      const rel = reqPath === "/" ? "index.html" : reqPath.replace(/^\/+/, "");
      const candidate = path.resolve(resolvedRoot, rel);
      if (!candidate.startsWith(resolvedRoot + path.sep) || !fs.existsSync(candidate)) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      const ext = path.extname(candidate).toLowerCase();
      res.writeHead(200, { "content-type": mime[ext] || "application/octet-stream" });
      fs.createReadStream(candidate).pipe(res);
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({
        url: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise((r) => server.close(() => r())),
      });
    });
  });
}

function writeSampleSite(siteDir) {
  fs.mkdirSync(siteDir, { recursive: true });
  fs.writeFileSync(
    path.join(siteDir, "styles.css"),
    [
      ":root {",
      "  --color-bg: #ffffff;",
      "  --color-ink: #9ca3af;",
      "  --color-muted: #9ca3af;",
      "}",
      "body { margin: 0; font-family: system-ui, sans-serif; background: var(--color-bg); color: var(--color-ink); }",
      ".hero { padding: 48px 24px; min-width: 520px; }",
      ".muted { color: var(--color-muted); }",
      ".cta { display: inline-block; margin-top: 16px; padding: 10px 18px; background: #14532d; color: #ffffff; text-decoration: none; border-radius: 6px; }",
      "",
    ].join("\n"),
    "utf8",
  );
  fs.writeFileSync(
    path.join(siteDir, "index.html"),
    [
      "<!doctype html>",
      '<html lang="en">',
      '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sample Landing</title><link rel="stylesheet" href="styles.css"></head>',
      "<body>",
      '<main class="hero">',
      "<h1>Clear, fast interfaces</h1>",
      '<p class="muted">Structured typography and responsive layouts.</p>',
      '<a class="cta" href="#details">Learn more</a>',
      "</main>",
      '<section id="details" style="padding:24px;"><h2>Details</h2><p>Accessible section content.</p></section>',
      "</body></html>",
      "",
    ].join("\n"),
    "utf8",
  );
}

function runInstalledFf(ffPath, args, cwd) {
  return spawnSync(process.execPath, [ffPath, ...args], {
    cwd,
    encoding: "utf8",
    timeout: 30_000,
  });
}

function runInstalledFfAsync(ffPath, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [ffPath, ...args], {
      cwd,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (d) => { stdout += d; });
    child.stderr.on("data", (d) => { stderr += d; });
    const timer = setTimeout(() => {
      try { child.kill("SIGKILL"); } catch { /* ignore */ }
      reject(new Error(`ff subprocess timed out: ${args.join(" ")}`));
    }, 30_000);
    child.on("error", (err) => { clearTimeout(timer); reject(err); });
    child.on("close", (status) => { clearTimeout(timer); resolve({ status, stdout, stderr }); });
  });
}

test("release tarball is byte-for-byte reproducible across two independent builds with valid SHA256SUMS", () => {
  const outA = makeTmp("ff-pkg-repro-a-");
  const outB = makeTmp("ff-pkg-repro-b-");
  try {
    const mA = buildDistribution({ outDir: outA });
    const mB = buildDistribution({ outDir: outB });

    assert.equal(mA.version, "1.0.0");
    assert.equal(mA.excludedCount, 0);
    assert.equal(mA.reproducibleTarball, true);
    assert.equal(mB.reproducibleTarball, true);
    assert.equal(mA.tarball.bytes, mB.tarball.bytes);
    assert.equal(mA.tarball.sha256, mB.tarball.sha256);
    assert.equal(JSON.stringify(mA.files), JSON.stringify(mB.files));

    const sumsPath = path.join(outA, "SHA256SUMS");
    assert.equal(fs.existsSync(sumsPath), true);
    const sumsText = fs.readFileSync(sumsPath, "utf8");
    assert.match(sumsText, new RegExp(`${mA.tarball.sha256}  ${mA.tarball.filename.replace(/\./g, "\\.")}`));
    const manifestSha = sha256File(path.join(outA, "manifest.json"));
    assert.match(sumsText, new RegExp(`${manifestSha}  manifest\\.json`));
    assert.equal(fs.readFileSync(path.join(outA, "manifest.json"), "utf8").includes("/home/"), false);
  } finally {
    fs.rmSync(outA, { recursive: true, force: true });
    fs.rmSync(outB, { recursive: true, force: true });
  }
});

test("packaged artifact passes integrity, privacy/security scan, and exact-artifact real-Chromium E2E workflow", async () => {
  const distTmp = makeTmp("ff-pkg-dist-");
  const installTmp = makeTmp("ff-pkg-install-");
  const workTmp = makeTmp("ff-pkg-work-");
  let srv = null;

  try {
    const manifest = buildDistribution({ outDir: distTmp });
    const tgzPath = path.join(distTmp, manifest.tarball.filename);
    const untar = spawnSync("tar", ["-xzf", tgzPath, "-C", installTmp], { encoding: "utf8" });
    assert.equal(untar.status, 0, untar.stderr);

    const skillDir = path.join(installTmp, "formforge-skill");
    const installedFf = path.join(skillDir, "scripts/ff.mjs");

    const secretRes = [
      /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
      /\bAKIA[0-9A-Z]{16}\b/,
      /\bsk_live_[A-Za-z0-9]{16,}\b/,
      /\b(?:ghp_|gho_)[A-Za-z0-9]{20,}\b/,
      /\bAIza[0-9A-Za-z_-]{30,}\b/,
    ];
    for (const f of manifest.files) {
      const full = path.join(skillDir, f.path);
      assert.equal(fs.existsSync(full), true, `Missing packaged file: ${f.path}`);
      assert.equal(fs.statSync(full).size, f.bytes, `Byte size mismatch: ${f.path}`);
      assert.equal(sha256File(full), f.sha256, `SHA-256 mismatch: ${f.path}`);
      if (/\.(?:mjs|js|json|md|html|css|txt)$/.test(f.path) && f.bytes <= 512_000) {
        const text = fs.readFileSync(full, "utf8");
        assert.equal(/\/(?:home|Users)\/[A-Za-z0-9._-]+\//.test(text), false, `Developer path leaked in ${f.path}`);
        for (const re of secretRes) {
          assert.equal(re.test(text), false, `Potential secret leaked in ${f.path}`);
        }
      }
    }

    const beforeSkillHash = hashTree(skillDir);

    const verRes = runInstalledFf(installedFf, ["--version"], workTmp);
    assert.equal(verRes.status, 0);
    assert.equal(JSON.parse(verRes.stdout).data.version, "1.0.0");

    assert.equal(runInstalledFf(installedFf, ["doctor", "--project", workTmp, "--json=false"], workTmp).status, 0);
    assert.equal(runInstalledFf(installedFf, ["route", "--intent", "Redesign hero contrast and responsive grid", "--project", workTmp, "--json=false"], workTmp).status, 0);
    assert.equal(runInstalledFf(installedFf, ["tokens", "generate", "--seed", "#165c42", "--project", workTmp, "--json=false"], workTmp).status, 0);
    assert.equal(runInstalledFf(installedFf, ["discover", "search", "--query", "pricing", "--project", workTmp, "--json=false"], workTmp).status, 0);

    const siteDir = path.join(workTmp, "site");
    writeSampleSite(siteDir);
    assert.equal(runInstalledFf(installedFf, ["extract", "--project", siteDir, "--json=false"], workTmp).status, 0);

    srv = await startStaticServer(siteDir);
    const vBefore = await runInstalledFfAsync(installedFf, ["verify", "--url", srv.url, "--project", siteDir, "--sarif", "--json"], workTmp);
    assert.ok(vBefore.status === 0 || vBefore.status === 1, `Unexpected verify exit ${vBefore.status}: ${vBefore.stdout} ${vBefore.stderr}`);
    assert.equal(JSON.parse(vBefore.stdout).command, "verify");

    const initRes = runInstalledFf(installedFf, ["handoff", "init", "--intent", "Fix contrast and mobile overflow", "--project", siteDir, "--json"], workTmp);
    assert.equal(initRes.status, 0, initRes.stderr);
    assert.equal(runInstalledFf(installedFf, ["handoff", "checkpoint", "--label", "pre-fix", "--project", siteDir, "--json"], workTmp).status, 0);

    const cssPath = path.join(siteDir, "styles.css");
    const proposalPath = path.join(workTmp, "patch.json");
    fs.writeFileSync(
      proposalPath,
      JSON.stringify({
        schemaVersion: "1.0.0",
        proposalId: "prop-pkg-e2e",
        projectDir: siteDir,
        experimentId: "exp-pkg-e2e",
        variantId: "var-fixed",
        patchability: "DIRECT_CSS",
        eligibleForAutoApply: true,
        targets: [
          {
            path: "styles.css",
            baseRevisionSha256: sha256File(cssPath),
            edits: [
              { expectedOriginal: "--color-ink: #9ca3af;", replacement: "--color-ink: #141916;" },
              { expectedOriginal: "--color-muted: #9ca3af;", replacement: "--color-muted: #46504a;" },
              { expectedOriginal: "min-width: 520px;", replacement: "" },
            ],
          },
        ],
      }),
      "utf8",
    );
    const patchRes = await runInstalledFfAsync(installedFf, ["handoff", "apply-patch", proposalPath, "--project", siteDir, "--json"], workTmp);
    assert.equal(patchRes.status, 0, patchRes.stdout + patchRes.stderr);
    assert.equal(JSON.parse(patchRes.stdout).data.status, "COMMITTED");

    const vAfter = await runInstalledFfAsync(installedFf, ["verify", "--url", srv.url, "--project", siteDir, "--json"], workTmp);
    assert.ok(vAfter.status === 0 || vAfter.status === 1, `Unexpected post-patch verify exit ${vAfter.status}: ${vAfter.stdout} ${vAfter.stderr}`);
    const vAfterEnv = JSON.parse(vAfter.stdout);
    assert.equal(vAfterEnv.data.verificationTier, "live-cdp");
    assert.equal(vAfterEnv.data.routeReports[0].responsive.issueCount, 0);
    assert.equal(vAfterEnv.data.routeReports[0].accessibility.wcagFailedCount, 0);
    assert.ok(vAfterEnv.data.browserEvidencePointers.length >= 4);

    assert.equal(runInstalledFf(installedFf, ["handoff", "status", "--project", siteDir, "--json=false"], workTmp).status, 0);
    assert.equal(runInstalledFf(installedFf, ["handoff", "stop", "--state", "PARTIALLY_COMPLETE", "--reason", "Exact-artifact E2E completed", "--project", siteDir, "--json"], workTmp).status, 0);
    assert.equal(runInstalledFf(installedFf, ["handoff", "seal", "--project", siteDir, "--json"], workTmp).status, 0);

    assert.equal(hashTree(skillDir), beforeSkillHash, "Installed skill bundle was mutated");
  } finally {
    if (srv) await srv.close();
    fs.rmSync(distTmp, { recursive: true, force: true });
    fs.rmSync(installTmp, { recursive: true, force: true });
    fs.rmSync(workTmp, { recursive: true, force: true });
  }
});
