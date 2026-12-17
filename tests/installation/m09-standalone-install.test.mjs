import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL, fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");

const { buildDistribution } = await import(
  pathToFileURL(path.join(REPO_ROOT, "tools/build-distribution.mjs")).href
);
const { installSkill, uninstallSkill } = await import(
  pathToFileURL(path.join(REPO_ROOT, "tools/install-smoke.mjs")).href
);

describe("M09 Standalone Skill Distribution, Spaced Paths & Host Adapters", () => {
  it("builds distributable skill artifact without repo root coupling and validates host adapters", () => {
    const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), "ff-dist-"));
    try {
      const manifest = buildDistribution({ outDir: tmpOut });
      assert.ok(manifest.totalFiles >= 300);
      assert.ok(manifest.skillMdLines <= 60);
      assert.ok(fs.existsSync(path.join(tmpOut, "formforge-skill/SKILL.md")));
      assert.ok(fs.existsSync(path.join(tmpOut, "formforge-skill/assets/policy/thresholds.json")));

      for (const host of ["codex", "claude", "gemini", "copilot", "generic"]) {
        const adp = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "adapters", host, "adapter.json"), "utf8"));
        assert.equal(adp.provider, host);
        assert.equal(adp.entrypoint, "scripts/formforge.mjs");
      }
    } finally {
      fs.rmSync(tmpOut, { recursive: true, force: true });
    }
  });

  it("installs into an external directory with spaces, installs npm deps, runs full pipeline offline from repo, and cleanly uninstalls own files", () => {
    const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "ff install space "));
    const skillInstallDir = path.join(sandbox, "skills", "formforge v5");
    const targetProject = path.join(sandbox, "client site project");

    try {
      // Preserve sibling unrelated files
      fs.mkdirSync(skillInstallDir, { recursive: true });
      const siblingFile = path.join(skillInstallDir, "unrelated-user-note.txt");
      fs.writeFileSync(siblingFile, "preserve me");

      const dry = installSkill({ targetDir: skillInstallDir, dryRun: true });
      assert.equal(dry.dryRun, true);
      assert.ok(dry.plannedCount >= 300);

      const installed = installSkill({ targetDir: skillInstallDir });
      assert.ok(installed.installedCount >= 300);

      // Install runtime dependencies cleanly inside the isolated spaced skill directory
      const npmRes = spawnSync("npm", ["ci", "--ignore-scripts", "--no-audit", "--no-fund"], {
        cwd: skillInstallDir,
        env: { ...process.env, PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: "1" },
        encoding: "utf8",
      });
      assert.equal(npmRes.status, 0, npmRes.stderr || npmRes.stdout);

      const standaloneCli = path.join(skillInstallDir, "scripts/formforge.mjs");
      const runStandalone = (args) =>
        spawnSync("node", [standaloneCli, ...args], {
          cwd: os.tmpdir(), // Deliberately NOT inside REPO_ROOT
          encoding: "utf8",
        });

      const docRes = runStandalone(["doctor", "--json"]);
      assert.equal(docRes.status, 0, docRes.stderr);
      const docJson = JSON.parse(docRes.stdout);
      assert.equal(docJson.skillRoot, skillInstallDir);
      assert.equal(docJson.chromium.available, true);

      const routeRes = runStandalone(["route", "--intent", "build a finance ledger", "--json"]);
      assert.equal(routeRes.status, 0);
      assert.equal(JSON.parse(routeRes.stdout).workflow, "build");

      const catRes = runStandalone(["catalog", "validate", "--json"]);
      assert.equal(catRes.status, 0);
      assert.equal(JSON.parse(catRes.stdout).valid, true);

      // Execute init -> plan -> select -> compile -> audit -> review request -> gate on spaced project dir
      fs.mkdirSync(targetProject, { recursive: true });
      const briefPath = path.join(sandbox, "client brief.json");
      fs.writeFileSync(
        briefPath,
        JSON.stringify({
          id: "spaced-observatory",
          rawBrief: "Build a serene architectural gallery space where visitors inspect structural models.",
          primaryUserTask: "Inspect structural models",
          stack: "vanilla",
        }),
      );

      for (const args of [
        ["init", "--project", targetProject, "--brief", briefPath, "--run", "s1", "--json"],
        ["plan", "--project", targetProject, "--run", "s1", "--json"],
        ["select", "--project", targetProject, "--run", "s1", "--json"],
        ["compile", "--project", targetProject, "--run", "s1", "--json"],
      ]) {
        const r = runStandalone(args);
        assert.equal(r.status, 0, `${args[0]} failed: ${r.stderr || r.stdout}`);
      }
      // audit --all finishes exit 3 because independent visual review has not been ingested yet
      assert.equal(runStandalone(["audit", "--project", targetProject, "--run", "s1", "--all", "--json"]).status, 3);
      assert.equal(runStandalone(["review", "request", "--project", targetProject, "--run", "s1", "--json"]).status, 0);
      const gateRes = runStandalone(["gate", "--project", targetProject, "--run", "s1", "--allow-limitations", "--json"]);
      assert.equal(gateRes.status, 0, `gate failed: ${gateRes.stderr || gateRes.stdout}`);

      // Uninstall only own manifest files and confirm sibling note remains
      const un = uninstallSkill(skillInstallDir);
      assert.ok(un.removedCount >= 300);
      assert.equal(fs.existsSync(siblingFile), true);
      assert.equal(fs.existsSync(standaloneCli), false);
    } finally {
      fs.rmSync(sandbox, { recursive: true, force: true });
    }
  });
});
