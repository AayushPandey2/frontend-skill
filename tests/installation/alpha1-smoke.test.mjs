import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  DIST_SCHEMA_VERSION,
  REQUIRED_PORTABLE_FILES,
  buildDistribution,
} from "../../tools/build-distribution.mjs";
import {
  installSkill,
  uninstallSkill,
  runInstallSmoke,
} from "../../tools/install-smoke.mjs";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TEST_DIR, "../..");

describe("Formforge distribution & isolated installation smoke (compatible with alpha.2)", () => {
  it("builds portable distribution with manifest, tarball, required files, and zero forbidden artifacts", () => {
    const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), "ff-alpha1-dist-"));
    try {
      const manifest = buildDistribution({ outDir: tmpOut, createTarball: true });
      assert.equal(manifest.schemaVersion, DIST_SCHEMA_VERSION);
      assert.equal(manifest.name, "formforge-skill");
      assert.equal(manifest.version, "6.0.0-alpha.4");
      assert.equal(manifest.tarball?.filename, "formforge-skill-6.0.0-alpha.4.tgz");
      assert.ok(manifest.totalFiles > 0);

      assert.equal(fs.existsSync(path.join(tmpOut, "manifest.json")), true);
      assert.equal(fs.existsSync(path.join(tmpOut, "formforge-skill-6.0.0-alpha.4.tgz")), true);

      const filePaths = new Set(manifest.files.map((f) => f.path));
      for (const req of REQUIRED_PORTABLE_FILES) {
        assert.equal(filePaths.has(req), true, `Missing required file in distribution: ${req}`);
      }
      for (const p of filePaths) {
        assert.equal(p.includes("node_modules"), false, `Forbidden node_modules in dist: ${p}`);
        assert.equal(p.endsWith("package-lock.json"), false, `Forbidden package-lock.json in dist: ${p}`);
        assert.equal(p.endsWith("gallery.html"), false, `Forbidden gallery.html in dist: ${p}`);
        assert.equal(p.endsWith(".tmp"), false, `Forbidden .tmp in dist: ${p}`);
      }
    } finally {
      fs.rmSync(tmpOut, { recursive: true, force: true });
    }
  });

  it("runInstallSmoke() passes end-to-end with SHA-256 immutability verified", async () => {
    const result = await runInstallSmoke();
    assert.equal(result.ok, true, `runInstallSmoke failed: ${JSON.stringify(result.errors)}`);
    assert.equal(result.milestone, "v6.0.0-alpha.4");
    assert.equal(result.version, "6.0.0-alpha.4");
    assert.equal(result.immutable, true);
    assert.deepEqual(result.errors, []);
    assert.ok(result.extractedFileCount > 0);
  });

  it("preserves installSkill and uninstallSkill exports cleanly", () => {
    const tmpTarget = fs.mkdtempSync(path.join(os.tmpdir(), "ff-alpha1-install-"));
    try {
      const dry = installSkill({ targetDir: tmpTarget, dryRun: true });
      assert.equal(dry.ok, true);
      assert.equal(dry.dryRun, true);
      assert.ok(dry.plannedCount > 0);

      const installed = installSkill({ targetDir: tmpTarget, dryRun: false });
      assert.equal(installed.ok, true);
      assert.equal(installed.installedCount, dry.plannedCount);
      assert.equal(fs.existsSync(path.join(tmpTarget, "scripts/ff.mjs")), true);

      const removed = uninstallSkill(tmpTarget);
      assert.equal(removed.ok, true);
      assert.equal(removed.removedCount, installed.installedCount);
      assert.equal(fs.existsSync(path.join(tmpTarget, "scripts/ff.mjs")), false);
    } finally {
      fs.rmSync(tmpTarget, { recursive: true, force: true });
    }
  });

  it("executes tools/install-smoke.mjs directly with exit 0 and valid JSON summary", () => {
    const res = spawnSync(process.execPath, [path.join(REPO_ROOT, "tools/install-smoke.mjs")], {
      cwd: REPO_ROOT,
      encoding: "utf8",
    });
    assert.equal(res.status, 0, `install-smoke.mjs failed: ${res.stdout}\n${res.stderr}`);
    const parsed = JSON.parse(res.stdout);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.milestone, "v6.0.0-alpha.4");
    assert.equal(parsed.immutable, true);
  });
});
