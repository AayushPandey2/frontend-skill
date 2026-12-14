import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";

import { loadAllCatalogItems, getCatalogItemById, loadCatalogIndex } from "../../skills/formforge/scripts/lib/catalog/load.mjs";
import { validateCatalog } from "../../skills/formforge/scripts/lib/catalog/validate.mjs";
import { detectDependencyCycles, resolveDependencyClosure } from "../../skills/formforge/scripts/lib/catalog/graph.mjs";
import { exportCatalogSelection } from "../../skills/formforge/scripts/lib/catalog/export.mjs";

test("all 300 migrated catalog assets pass schema, hash, license, and family motion validation", () => {
  const res = validateCatalog();
  assert.equal(res.valid, true, res.errors.join("\n"));
  assert.equal(res.checked, 300);

  const idx = loadCatalogIndex();
  assert.equal(idx.totalItems, 300);
  assert.equal(idx.acceptedItems, 300);

  // Verify no hardcoded score=97 leaks into V5 catalog metadata
  const sample = getCatalogItemById("cmp-buttons-animated-cta");
  assert.equal(sample.score, undefined);
  assert.equal(sample.observedQuality, null);
  assert.ok(sample.authorPriors.estimatedCraft > 0 && sample.authorPriors.estimatedCraft <= 1);
});

test("dependency graph detects cycles and resolves closures cleanly", () => {
  const items = loadAllCatalogItems({ includeAllStatuses: true });
  const check = detectDependencyCycles(items);
  assert.deepEqual(check.cycles, []);
  assert.deepEqual(check.missing, []);

  const cyclic = [
    { id: "a", dependencies: ["b"] },
    { id: "b", dependencies: ["a"] },
  ];
  assert.equal(detectDependencyCycles(cyclic).cycles.length, 1);
  assert.throws(() => resolveDependencyClosure(["a"], cyclic), /Cyclic catalog dependency/);
});

test("selective export copies only requested asset files and manifest, never demos", (t) => {
  const out = mkdtempSync(path.join(tmpdir(), "ff-export-"));
  t.after(() => rmSync(out, { recursive: true, force: true }));

  const res = exportCatalogSelection(["cmp-buttons-animated-cta", "bg-concentric-rings"], out);
  assert.equal(res.count, 2);
  assert.ok(fs.existsSync(path.join(out, "export-manifest.json")));
  assert.ok(fs.existsSync(path.join(out, "cmp-buttons-animated-cta/component.css")));
  assert.ok(!fs.existsSync(path.join(out, "cmp-buttons-animated-cta/demo")));
  assert.ok(!fs.existsSync(path.join(out, "cmp-buttons-primary")));
});
