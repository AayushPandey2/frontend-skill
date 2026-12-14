import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";

import { SKILL_ROOT, resolveInside, safeSlug, routeSlug } from "../../skills/formforge/scripts/lib/core/paths.mjs";
import { EXIT_CODES } from "../../skills/formforge/scripts/lib/core/errors.mjs";
import { canonicalJson, sha256 } from "../../skills/formforge/scripts/lib/core/hash.mjs";
import { readJson, writeJsonAtomic } from "../../skills/formforge/scripts/lib/core/io.mjs";
import { validateSchema, listSchemaFiles } from "../../skills/formforge/scripts/lib/core/schema.mjs";
import { getThresholds, getProfiles, getPolicyBundleDigest } from "../../skills/formforge/scripts/lib/core/config.mjs";
import { loadRuleRegistry } from "../../skills/formforge/scripts/lib/policy/registry.mjs";
import { evaluatePolicy } from "../../skills/formforge/scripts/lib/policy/evaluate.mjs";
import { validateException } from "../../skills/formforge/scripts/lib/policy/exceptions.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");

test("all 14 JSON schemas exist and compile cleanly", () => {
  const files = listSchemaFiles();
  assert.equal(files.length, 14);
  const thresholds = getThresholds();
  const res = validateSchema("policy", thresholds);
  assert.equal(res.valid, true, res.errors.join("; "));
});

test("all 44 legacy rules map cleanly to V5 rules with no missing or duplicate mappings", () => {
  const legacy = readJson(path.join(ROOT, "research/migration/parity.json")).legacyRules;
  const { bundle, byId, legacyToV5 } = loadRuleRegistry();
  assert.equal(legacy.length, 44);
  for (const r of legacy) {
    assert.ok(legacyToV5.has(r.legacyId), `Missing V5 mapping for legacy rule ${r.legacyId}`);
    assert.ok(byId.has(legacyToV5.get(r.legacyId)));
  }
  assert.equal(legacyToV5.size, 44);
  assert.ok(bundle.rules.length >= 20);
});

test("profile selection weights sum to 1.0 and non-waivable keys are protected", () => {
  const profiles = getProfiles();
  const sum = (w) => Number(Object.values(w).reduce((a, b) => a + b, 0).toFixed(6));
  assert.equal(sum(profiles.defaultWeights), 1);
  for (const [name, mp] of Object.entries(profiles.motionProfiles)) {
    assert.equal(sum(mp.weights), 1, `motionProfile ${name} weights must sum to 1.0`);
  }
  assert.ok(profiles.nonWaivableKeys.includes("minimumApplicableRadiusPx"));
  assert.ok(profiles.nonWaivableKeys.includes("referenceCoverage"));
});

test("path resolution blocks directory traversal and symlink escape", (t) => {
  const base = mkdtempSync(path.join(tmpdir(), "ff-path-"));
  const outside = mkdtempSync(path.join(tmpdir(), "ff-out-"));
  t.after(() => {
    rmSync(base, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  });
  assert.throws(() => resolveInside(base, "../escape.txt"), /escapes configured root/);
  const link = path.join(base, "escape-link");
  symlinkSync(outside, link);
  assert.throws(() => resolveInside(base, "escape-link"), /Symlink target escapes/);
  assert.equal(routeSlug("/docs/api/v1"), "docs_api_v1");
  assert.equal(safeSlug("../Bad Name!"), "bad-name");
});

test("canonicalJson and atomic writes are deterministic", (t) => {
  const d = mkdtempSync(path.join(tmpdir(), "ff-io-"));
  t.after(() => rmSync(d, { recursive: true, force: true }));
  const a = { z: 1, a: { c: 3, b: 2 } };
  const b = { a: { b: 2, c: 3 }, z: 1 };
  assert.equal(canonicalJson(a), canonicalJson(b));
  assert.equal(sha256(a), sha256(b));
  const out = path.join(d, "nested/state.json");
  writeJsonAtomic(out, a);
  assert.deepEqual(readJson(out), a);
  assert.ok(getPolicyBundleDigest().length === 64);
});

test("policy evaluation fails closed on missing evidence and blocks wildcard exceptions", () => {
  const evalMissing = evaluatePolicy({ workflow: "build", hasRenderedDom: true }, []);
  assert.equal(evalMissing.decision, "BLOCKED");
  assert.ok(evalMissing.mandatoryBlocked > 0);

  const { byId } = loadRuleRegistry();
  const uiRule = byId.get("UI-001");
  assert.equal(
    validateException({ ruleId: "UI-001", instanceOrRegion: "*", type: "platform_or_user_required", reason: "wildcard attempt", evidencePaths: ["a"], approvalStatus: "APPROVED" }, uiRule).valid,
    false,
  );
  assert.equal(
    validateException({ ruleId: "UI-001", instanceOrRegion: "#submit-btn", type: "platform_or_user_required", reason: "Native file picker required by OS security policy", evidencePaths: ["shot.png"], approvalStatus: "APPROVED" }, uiRule).valid,
    true,
  );
});

test("templates validate cleanly against JSON schemas", () => {
  const tplDir = path.join(SKILL_ROOT, "assets/templates");
  for (const [file, schema] of [
    ["brief.json", "brief"],
    ["design-dna.json", "design-dna"],
    ["design-ir.json", "design-ir"],
    ["review.json", "review"],
  ]) {
    const data = readJson(path.join(tplDir, file));
    const res = validateSchema(schema, data);
    assert.equal(res.valid, true, `${file} failed ${schema}: ${res.errors.join("; ")}`);
  }
});

test("SKILL.md is <= 60 lines and CLI typed exit contracts enforce BAD_ARGS and BLOCKED", () => {
  const lines = fs.readFileSync(path.join(SKILL_ROOT, "SKILL.md"), "utf8").trimEnd().split("\n").length;
  assert.ok(lines <= 60, `SKILL.md has ${lines} lines (max 60)`);

  const r = spawnSync(process.execPath, [path.join(SKILL_ROOT, "scripts/formforge.mjs"), "doctor", "--json"], { encoding: "utf8" });
  assert.equal(r.status, EXIT_CODES.OK);
  const doc = JSON.parse(r.stdout);
  assert.equal(doc.ok, true);

  const missingProject = spawnSync(process.execPath, [path.join(SKILL_ROOT, "scripts/formforge.mjs"), "prototype", "--json"], { encoding: "utf8" });
  assert.equal(missingProject.status, EXIT_CODES.BAD_ARGS);

  const emptyProj = mkdtempSync(path.join(tmpdir(), "ff-m02-empty-"));
  try {
    const blockedGate = spawnSync(process.execPath, [path.join(SKILL_ROOT, "scripts/formforge.mjs"), "gate", "--project", emptyProj, "--run", "nonexistent-run", "--json"], { encoding: "utf8" });
    assert.equal(blockedGate.status, EXIT_CODES.BLOCKED);
  } finally {
    rmSync(emptyProj, { recursive: true, force: true });
  }
});
