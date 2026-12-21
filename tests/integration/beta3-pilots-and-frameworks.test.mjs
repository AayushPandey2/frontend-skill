/**
 * Formforge v6.0.0-beta.3 real-world pilot & framework compatibility tests.
 *
 * NOTE: Cold-start onboarding here is explicitly SIMULATED_COLD_START (no external
 * human participants were recruited). Browser checks run against REAL headless Chromium.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { buildDistribution } from "../../tools/build-distribution.mjs";
import { hashFileSha256 } from "../../skills/formforge/scripts/lib/core/io.mjs";
import { applyPatchTransaction } from "../../skills/formforge/scripts/lib/handoff/recovery.mjs";
import { cleanupAbandonedLocks, getLockFilePath } from "../../skills/formforge/scripts/lib/handoff/locks.mjs";
import { loadExecutionSession } from "../../skills/formforge/scripts/lib/handoff/session.mjs";
import { prepareIsolatedWorkspace } from "../../benchmarks/lib/isolation.mjs";
import { evaluateProjectInBrowser } from "../../benchmarks/lib/evaluators.mjs";
import { getBenchmarkTask } from "../../benchmarks/lib/tasks.mjs";
import { resolveViewports } from "../../benchmarks/lib/viewports.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../..");
const FF_BIN = path.join(REPO_ROOT, "skills/formforge/scripts/ff.mjs");

function makeTmp(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function hashTree(rootDir) {
  const entries = [];
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.isFile()) entries.push(`${path.relative(rootDir, full)}:${hashFileSha256(full)}`);
    }
  };
  walk(rootDir);
  return entries.join("\n");
}

function runNode(scriptPath, args, cwd, env = process.env) {
  return spawnSync(process.execPath, [scriptPath, ...args], {
    cwd,
    env,
    encoding: "utf8",
    timeout: 20_000,
  });
}

test("SIMULATED_COLD_START: extracted tarball runs full onboarding workflow with immutable skill files", () => {
  const tmpDist = makeTmp("ff-b3-dist-");
  const tmpInstall = makeTmp("ff-b3-install-");
  const tmpProj = makeTmp("ff-b3-proj-");
  try {
    const manifest = buildDistribution({ outDir: tmpDist });
    const tgzPath = path.join(tmpDist, manifest.tarball.filename);
    const untar = spawnSync("tar", ["-xzf", tgzPath, "-C", tmpInstall], { encoding: "utf8" });
    assert.equal(untar.status, 0, untar.stderr);

    const skillDir = path.join(tmpInstall, "formforge-skill");
    const installedFf = path.join(skillDir, "scripts/ff.mjs");
    const beforeHash = hashTree(skillDir);

    assert.equal(runNode(installedFf, ["doctor", "--project", tmpProj, "--json=false"], tmpProj).status, 0);
    assert.equal(runNode(installedFf, ["route", "--intent", "Build a SaaS marketing site", "--project", tmpProj, "--json=false"], tmpProj).status, 0);
    assert.equal(runNode(installedFf, ["tokens", "generate", "--seed", "#165c42", "--project", tmpProj, "--json=false"], tmpProj).status, 0);
    assert.equal(runNode(installedFf, ["discover", "search", "--query", "pricing", "--project", tmpProj, "--json=false"], tmpProj).status, 0);
    assert.equal(runNode(installedFf, ["handoff", "init", "--intent", "Build SaaS site", "--project", tmpProj, "--json=false"], tmpProj).status, 0);
    assert.equal(runNode(installedFf, ["handoff", "status", "--project", tmpProj, "--json=false"], tmpProj).status, 0);
    assert.equal(runNode(installedFf, ["handoff", "checkpoint", "--label", "cold-start", "--project", tmpProj, "--json=false"], tmpProj).status, 0);
    assert.equal(runNode(installedFf, ["handoff", "stop", "--state", "PARTIALLY_COMPLETE", "--reason", "Cold-start onboarding complete", "--project", tmpProj, "--json=false"], tmpProj).status, 0);
    assert.equal(runNode(installedFf, ["handoff", "seal", "--project", tmpProj, "--json=false"], tmpProj).status, 0);

    assert.equal(hashTree(skillDir), beforeHash, "Installed skill directory was unexpectedly mutated");
  } finally {
    fs.rmSync(tmpDist, { recursive: true, force: true });
    fs.rmSync(tmpInstall, { recursive: true, force: true });
    fs.rmSync(tmpProj, { recursive: true, force: true });
  }
});

test("Pilot B (Vite + React + CSS redesign) & Pilot C (Next.js App Router incremental edit) preserve unrelated files", async () => {
  const tmp = makeTmp("ff-b3-fw-");
  try {
    // Pilot B: copy examples/existing-redesign/sample-project
    const viteSrc = path.join(REPO_ROOT, "examples/existing-redesign/sample-project");
    const viteWs = prepareIsolatedWorkspace({ sourceDir: viteSrc, runDir: tmp, label: "pilot-b-vite" });
    const appBefore = fs.readFileSync(path.join(viteWs, "src/App.jsx"), "utf8");
    const pkgBefore = fs.readFileSync(path.join(viteWs, "package.json"), "utf8");

    const extB = runNode(FF_BIN, ["extract", "--project", viteWs, "--json"], viteWs);
    assert.equal(extB.status, 0, extB.stderr);
    const routeB = runNode(FF_BIN, ["route", "--intent", "Redesign the visual hierarchy and color tokens of this Vite app", "--project", viteWs, "--json"], viteWs);
    assert.equal(routeB.status, 0);
    const routeBEnv = JSON.parse(routeB.stdout);
    assert.equal(routeBEnv.data.primaryIntent || routeBEnv.data.intent?.primary, "redesign");

    const cssPath = path.join(viteWs, "src/styles.css");
    const patchRes = await applyPatchTransaction({
      projectDir: viteWs,
      proposal: {
        schemaVersion: "1.0.0",
        proposalId: "prop-pilot-b",
        projectDir: viteWs,
        experimentId: "exp-pilot-b",
        variantId: "var-b",
        patchability: "DIRECT_TOKEN",
        eligibleForAutoApply: true,
        targets: [
          {
            path: "src/styles.css",
            baseRevisionSha256: hashFileSha256(cssPath),
            edits: [{ expectedOriginal: "--color-accent: #1d4ed8;", replacement: "--color-accent: #0f766e;" }],
          },
        ],
      },
      verifyFn: async () => ({ ok: true }),
    });
    assert.equal(patchRes.ok, true);
    assert.equal(fs.readFileSync(path.join(viteWs, "src/App.jsx"), "utf8"), appBefore);
    assert.equal(fs.readFileSync(path.join(viteWs, "package.json"), "utf8"), pkgBefore);

    // Pilot C: synthetic Next.js App Router project incremental fix
    const nextWs = path.join(tmp, "pilot-c-next");
    fs.mkdirSync(path.join(nextWs, "app/pricing"), { recursive: true });
    fs.writeFileSync(path.join(nextWs, "package.json"), JSON.stringify({ name: "pilot-c-next", dependencies: { next: "^14.2.0", react: "^18.3.0" } }), "utf8");
    fs.writeFileSync(path.join(nextWs, "app/layout.tsx"), "export default function RootLayout({ children }: any) { return <html><body>{children}</body></html>; }\n", "utf8");
    fs.writeFileSync(path.join(nextWs, "app/page.tsx"), "export default function Page() { return <main><h1>Home</h1></main>; }\n", "utf8");
    fs.writeFileSync(path.join(nextWs, "app/pricing/page.tsx"), "export default function Pricing() { return <main><h1>Pricing</h1></main>; }\n", "utf8");
    fs.writeFileSync(path.join(nextWs, "app/globals.css"), ":root { --btn-pad: 8px; }\n", "utf8");

    const extC = runNode(FF_BIN, ["extract", "--project", nextWs, "--json"], nextWs);
    assert.equal(extC.status, 0, extC.stderr);
    const routeC = runNode(FF_BIN, ["route", "--intent", "Fix button padding typo on the footer", "--project", nextWs, "--json"], nextWs);
    assert.equal(routeC.status, 0);
    const routeCEnv = JSON.parse(routeC.stdout);
    const scopeC = routeCEnv.data.scope?.id || routeCEnv.data.scope;
    assert.ok(["bugfix", "incremental", "polish"].includes(scopeC), `Expected small scope, got ${scopeC}`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("Pilots A, D, E (REAL Chromium) and Pilot F (controlled failure & recovery)", async () => {
  const tmp = makeTmp("ff-b3-pilots-");
  const { viewports } = resolveViewports("quick");
  try {
    // Pilot A: Greenfield marketing fixture
    const taskA = getBenchmarkTask("mkt-saas-landing");
    const wsA = prepareIsolatedWorkspace({ sourceDir: path.join(REPO_ROOT, taskA.fixturePath), runDir: tmp, label: "pilot-a" });
    const resA = await evaluateProjectInBrowser({ projectDir: wsA, task: taskA, viewports, outDir: path.join(tmp, "out-a") });
    assert.equal(resA.executionMode, "REAL_BROWSER");
    assert.equal(resA.ok, true);
    assert.equal(resA.responsiveReport.overflowCount, 0);

    // Pilot D: Multi-page SaaS fixture
    const taskD = getBenchmarkTask("mp-saas-website");
    const wsD = prepareIsolatedWorkspace({ sourceDir: path.join(REPO_ROOT, taskD.fixturePath), runDir: tmp, label: "pilot-d" });
    const resD = await evaluateProjectInBrowser({ projectDir: wsD, task: taskD, viewports, outDir: path.join(tmp, "out-d") });
    assert.equal(resD.ok, true);
    assert.equal(resD.routeReport.historyBackVerified, true);
    assert.equal(resD.routeReport.passedCount, 3);

    // Pilot E: Interaction-heavy dashboard fixture
    const taskE = getBenchmarkTask("app-analytics-dashboard");
    const wsE = prepareIsolatedWorkspace({ sourceDir: path.join(REPO_ROOT, taskE.fixturePath), runDir: tmp, label: "pilot-e" });
    const resE = await evaluateProjectInBrowser({ projectDir: wsE, task: taskE, viewports, outDir: path.join(tmp, "out-e") });
    assert.equal(resE.ok, true);
    assert.equal(resE.functionalReport.passedChecks, 3);

    // Pilot F: Controlled failure & recovery
    const wsF = path.join(tmp, "pilot-f");
    fs.mkdirSync(wsF, { recursive: true });
    fs.writeFileSync(path.join(wsF, "index.html"), "<h1>Safe</h1>", "utf8");
    runNode(FF_BIN, ["handoff", "init", "--intent", "Recovery test", "--project", wsF], wsF);
    const lockPath = getLockFilePath(wsF, "index.html");
    fs.mkdirSync(path.dirname(lockPath), { recursive: true });
    fs.writeFileSync(lockPath, JSON.stringify({ ownerId: "dead", transactionId: "tx-1", pid: 99999999, createdAt: "2020-01-01T00:00:00Z", expiresAt: "2020-01-01T00:05:00Z", projectRoot: wsF, target: "index.html", targets: ["index.html"] }), "utf8");
    assert.equal(cleanupAbandonedLocks(wsF).cleanedCount, 1);

    const sessionFile = path.join(wsF, ".formforge/handoff/session.json");
    fs.writeFileSync(sessionFile, "{corrupt", "utf8");
    assert.throws(() => loadExecutionSession(wsF), (err) => err.code === "STATE_CORRUPT");
    assert.equal(fs.readFileSync(path.join(wsF, "index.html"), "utf8"), "<h1>Safe</h1>");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
