/**
 * Formforge v6.0.0-rc.1 reproducible packaging, integrity/privacy scan,
 * and exact-artifact end-to-end real-Chromium workflow verification.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { buildDistribution } from "../../tools/build-distribution.mjs";
import { startBenchmarkServer } from "../../benchmarks/lib/isolation.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../..");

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

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, ent.name);
    const d = path.join(dst, ent.name);
    if (ent.isDirectory()) copyDir(s, d);
    else if (ent.isFile()) fs.copyFileSync(s, d);
  }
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

test("RC.1 tarball is byte-for-byte reproducible across two independent builds with valid SHA256SUMS", () => {
  const outA = makeTmp("ff-rc1-repro-a-");
  const outB = makeTmp("ff-rc1-repro-b-");
  try {
    const mA = buildDistribution({ outDir: outA });
    const mB = buildDistribution({ outDir: outB });

    assert.equal(mA.version, "6.0.0-rc.1");
    assert.equal(mA.reproducibleTarball, true);
    assert.equal(mB.reproducibleTarball, true);
    assert.equal(mA.tarball.bytes, mB.tarball.bytes);
    assert.equal(mA.tarball.sha256, mB.tarball.sha256);
    assert.equal(JSON.stringify(mA.files), JSON.stringify(mB.files));
    assert.equal(typeof mA.sourceCommit === "string" || mA.sourceCommit === null, true);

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

test("RC.1 packaged artifact passes full integrity, privacy/security scan, and exact-artifact real-Chromium E2E workflow", async () => {
  const distTmp = makeTmp("ff-rc1-dist-");
  const installTmp = makeTmp("ff-rc1-install-");
  const workTmp = makeTmp("ff-rc1-work-");
  let srv = null;

  try {
    const manifest = buildDistribution({ outDir: distTmp });
    const tgzPath = path.join(distTmp, manifest.tarball.filename);
    const untar = spawnSync("tar", ["-xzf", tgzPath, "-C", installTmp], { encoding: "utf8" });
    assert.equal(untar.status, 0, untar.stderr);

    const skillDir = path.join(installTmp, "formforge-skill");
    const installedFf = path.join(skillDir, "scripts/ff.mjs");

    // 1. Verify every file digest/size against manifest + scan for host path leaks & secrets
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

    // 2. Exact-artifact cold-start onboarding outside the repo
    const verRes = runInstalledFf(installedFf, ["--version"], workTmp);
    assert.equal(verRes.status, 0);
    assert.equal(JSON.parse(verRes.stdout).data.version, "6.0.0-rc.1");

    assert.equal(runInstalledFf(installedFf, ["doctor", "--project", workTmp, "--json=false"], workTmp).status, 0);
    assert.equal(runInstalledFf(installedFf, ["route", "--intent", "Redesign hero contrast and responsive grid", "--project", workTmp, "--json=false"], workTmp).status, 0);
    assert.equal(runInstalledFf(installedFf, ["tokens", "generate", "--seed", "#165c42", "--project", workTmp, "--json=false"], workTmp).status, 0);
    assert.equal(runInstalledFf(installedFf, ["discover", "search", "--query", "pricing", "--project", workTmp, "--json=false"], workTmp).status, 0);

    // 3. Copy initial flawed site into isolated workTmp/site and exercise real Chromium verify -> patch -> re-verify -> seal
    const siteDir = path.join(workTmp, "site");
    copyDir(path.join(REPO_ROOT, "benchmarks/fixtures/variants/mkt-saas-landing-initial"), siteDir);
    assert.equal(runInstalledFf(installedFf, ["extract", "--project", siteDir, "--json=false"], workTmp).status, 0);

    srv = await startBenchmarkServer(siteDir);
    const vBefore = await runInstalledFfAsync(installedFf, ["verify", "--url", srv.url, "--project", siteDir, "--sarif", "--json"], workTmp);
    assert.ok(vBefore.status === 0 || vBefore.status === 1, `Unexpected verify exit ${vBefore.status}: stdout=${vBefore.stdout} stderr=${vBefore.stderr}`);
    const vBeforeEnv = JSON.parse(vBefore.stdout);
    assert.equal(vBeforeEnv.command, "verify");

    const initRes = runInstalledFf(installedFf, ["handoff", "init", "--intent", "Fix contrast and mobile overflow", "--project", siteDir, "--json"], workTmp);
    assert.equal(initRes.status, 0, initRes.stderr);
    assert.equal(runInstalledFf(installedFf, ["handoff", "checkpoint", "--label", "pre-fix", "--project", siteDir, "--json"], workTmp).status, 0);

    // Build and apply a scoped DIRECT_CSS patch using installed ff handoff apply-patch
    const cssPath = path.join(siteDir, "styles.css");
    const proposalPath = path.join(workTmp, "patch.json");
    fs.writeFileSync(
      proposalPath,
      JSON.stringify({
        schemaVersion: "1.0.0",
        proposalId: "prop-rc1-e2e",
        projectDir: siteDir,
        experimentId: "exp-rc1-e2e",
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
    assert.equal(vAfterEnv.data.routeReports[0].responsive.issueCount, 0, "Expected 0 responsive overflow issues after patch");
    assert.equal(vAfterEnv.data.routeReports[0].accessibility.wcagFailedCount, 0, "Expected 0 WCAG contrast failures after patch");
    assert.ok(vAfterEnv.data.browserEvidencePointers.length >= 4, "Expected >= 4 real Chromium screenshots");

    assert.equal(runInstalledFf(installedFf, ["handoff", "status", "--project", siteDir, "--json=false"], workTmp).status, 0);
    assert.equal(runInstalledFf(installedFf, ["handoff", "stop", "--state", "PARTIALLY_COMPLETE", "--reason", "RC.1 exact-artifact E2E completed", "--project", siteDir, "--json"], workTmp).status, 0);
    assert.equal(runInstalledFf(installedFf, ["handoff", "seal", "--project", siteDir, "--json"], workTmp).status, 0);

    // 4. Verify extracted skill bundle remained 100% immutable
    assert.equal(hashTree(skillDir), beforeSkillHash, "Installed RC.1 skill bundle was mutated");
  } finally {
    if (srv) await srv.close();
    fs.rmSync(distTmp, { recursive: true, force: true });
    fs.rmSync(installTmp, { recursive: true, force: true });
    fs.rmSync(workTmp, { recursive: true, force: true });
  }
});
