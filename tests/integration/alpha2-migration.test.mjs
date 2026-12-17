import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TEST_DIR, "../..");
const SKILL_ROOT = path.join(REPO_ROOT, "skills/formforge");

describe("Formforge v6.0.0-alpha.2 reference migration & repository validation", () => {
  it("verifies reference-migration-manifest.json accounts for all 36 legacy guides -> 15 canonical guides", () => {
    const manifestPath = path.join(REPO_ROOT, ".alpha2-evidence/reference-migration-manifest.json");
    assert.equal(fs.existsSync(manifestPath), true, "Missing .alpha2-evidence/reference-migration-manifest.json");
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

    assert.equal(manifest.schemaVersion, "6.0.0-alpha.2");
    assert.equal(manifest.coveragePercent, 100);
    assert.equal(manifest.baseline.totalLegacyGuides, 36);
    assert.equal(manifest.totalAccountedLegacyGuides, 36);
    assert.equal(manifest.entries.length, 36);
    assert.equal(manifest.canonicalGuides.length, 15);

    const validActions = new Set(["RETAIN", "MERGE", "REWRITE", "REMOVE", "DEFER"]);
    const canonicalSet = new Set(manifest.canonicalGuides);
    const seenLegacy = new Set();

    for (const guide of manifest.canonicalGuides) {
      assert.equal(fs.existsSync(path.join(SKILL_ROOT, guide)), true, `Missing canonical guide on disk: ${guide}`);
    }

    for (const entry of manifest.entries) {
      assert.equal(seenLegacy.has(entry.legacyPath), false, `Duplicate legacy entry: ${entry.legacyPath}`);
      seenLegacy.add(entry.legacyPath);
      assert.equal(validActions.has(entry.action), true, `Invalid action ${entry.action} for ${entry.legacyPath}`);
      if (entry.action !== "REMOVE") {
        assert.equal(canonicalSet.has(entry.targetPath), true, `Target not in 15 canonical guides: ${entry.targetPath}`);
      }
    }
  });

  it("confirms legacy reference directories are deleted and validate-repo.mjs passes with 0 errors", () => {
    for (const legacyDir of ["commands", "roadmaps", "roles"]) {
      assert.equal(fs.existsSync(path.join(SKILL_ROOT, "references", legacyDir)), false);
    }

    const res = spawnSync(process.execPath, [path.join(REPO_ROOT, "tools/validate-repo.mjs")], {
      cwd: REPO_ROOT,
      encoding: "utf8",
    });
    assert.equal(res.status, 0, `validate-repo.mjs failed: ${res.stdout}\n${res.stderr}`);
    const report = JSON.parse(res.stdout);
    assert.equal(report.ok, true);
    assert.equal(report.milestone, "v6.0.0-alpha.4");
    assert.equal(report.errorCount, 0);
    assert.deepEqual(report.errors, []);
  });
});
