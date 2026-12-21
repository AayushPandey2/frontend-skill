import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TEST_DIR, "../..");
const SKILL_ROOT = path.join(REPO_ROOT, "skills/formforge");

describe("Formforge v6.0.0-alpha.1 migration & repository validation (compatible with alpha.2)", () => {
  it("confirms verified alpha.1 deletions are absent", () => {
    const deletedPaths = [
      "skills/formforge/package-lock.json",
      "skills/formforge/assets/catalog/indexes",
      "skills/formforge/assets/kit/starters/vanilla.html",
      "tools/migrate.mjs",
      "tools/seed-v5-catalog.mjs",
      "skills/formforge/assets/catalog/gallery.html",
    ];
    for (const rel of deletedPaths) {
      assert.equal(
        fs.existsSync(path.join(REPO_ROOT, rel)),
        false,
        `Expected deleted path to be absent: ${rel}`,
      );
    }
  });

  it("confirms gallery.html moved to studio/src/gallery/gallery.html and canonical catalog index exists", () => {
    const movedGallery = path.join(REPO_ROOT, "studio/src/gallery/gallery.html");
    assert.equal(fs.existsSync(movedGallery), true);
    const html = fs.readFileSync(movedGallery, "utf8");
    assert.match(html, /<!doctype html>|<html/i);

    const catalogIndex = path.join(SKILL_ROOT, "assets/catalog/index.json");
    assert.equal(fs.existsSync(catalogIndex), true);
    const parsed = JSON.parse(fs.readFileSync(catalogIndex, "utf8"));
    assert.equal(typeof parsed, "object");
    assert.notEqual(parsed, null);
  });

  it("verifies package manifests adhere to zero-dependency portability contract", () => {
    const rootPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
    assert.equal(rootPkg.version, "6.0.0-rc.1");
    assert.equal(rootPkg.engines?.node, ">=18.18.0");
    assert.ok(rootPkg.scripts?.["test:alpha1"]);
    assert.ok(rootPkg.scripts?.["test:alpha2"]);
    assert.equal(rootPkg.scripts?.["smoke:install"], "node tools/install-smoke.mjs");

    const skillPkg = JSON.parse(fs.readFileSync(path.join(SKILL_ROOT, "package.json"), "utf8"));
    assert.equal(skillPkg.name, "formforge-skill");
    assert.equal(skillPkg.version, "6.0.0-rc.1");
    assert.equal(skillPkg.type, "module");
    assert.equal(skillPkg.engines?.node, ">=18.18.0");
    assert.deepEqual(skillPkg.dependencies, {});
    assert.deepEqual(skillPkg.bin, {
      formforge: "./scripts/ff.mjs",
      ff: "./scripts/ff.mjs",
    });
    assert.equal(Object.prototype.hasOwnProperty.call(skillPkg, "optionalPeerDependencies"), false);
    assert.deepEqual(skillPkg.peerDependencies, {
      "playwright-core": ">=1.40.0",
      "axe-core": ">=4.8.0",
    });
    assert.deepEqual(skillPkg.peerDependenciesMeta, {
      "playwright-core": { optional: true },
      "axe-core": { optional: true },
    });
  });

  it("verifies migration-manifest.json 100% coverage and action integrity when present", (t) => {
    const manifestPath = path.join(REPO_ROOT, ".alpha1-evidence/migration-manifest.json");
    if (!fs.existsSync(manifestPath)) {
      t.diagnostic(".alpha1-evidence/migration-manifest.json not present on clean checkout; verified core deletions above.");
      return;
    }
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    assert.equal(manifest.coveragePercent, 100);
    assert.equal(manifest.totalAccountedFiles, manifest.totalBaselineFiles);
    assert.equal(manifest.entries.length, manifest.totalBaselineFiles);

    for (const entry of manifest.entries) {
      if (entry.action === "DELETE") {
        assert.equal(
          fs.existsSync(path.join(REPO_ROOT, entry.sourcePath)),
          false,
          `Manifest DELETE path still exists: ${entry.sourcePath}`,
        );
      } else if (entry.action === "MOVE" && entry.destinationPath) {
        assert.equal(
          fs.existsSync(path.join(REPO_ROOT, entry.destinationPath)),
          true,
          `Manifest MOVE destination missing: ${entry.destinationPath}`,
        );
      }
    }
  });

  it("runs tools/validate-repo.mjs cleanly with ok: true and 0 errors", () => {
    const res = spawnSync(process.execPath, [path.join(REPO_ROOT, "tools/validate-repo.mjs")], {
      cwd: REPO_ROOT,
      encoding: "utf8",
    });
    assert.equal(res.status, 0, `validate-repo.mjs failed: ${res.stdout}\n${res.stderr}`);
    const report = JSON.parse(res.stdout);
    assert.equal(report.ok, true);
    assert.equal(report.milestone, "v6.0.0-rc.1");
    assert.equal(report.errorCount, 0);
    assert.deepEqual(report.errors, []);
    assert.ok(report.checksPassed > 0);
    assert.equal(report.checksFailed, 0);
  });
});
