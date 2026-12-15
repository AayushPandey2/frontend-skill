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

test("all 169 curated catalog assets pass schema, hash, license, and zero-harness-glue validation", () => {
  const res = validateCatalog();
  assert.equal(res.valid, true, res.errors.join("\n"));
  assert.ok(res.checked >= 165);

  const idx = loadCatalogIndex();
  assert.ok(idx.totalItems >= 165);
  assert.ok(idx.acceptedItems >= 165);

  // Verify no hardcoded score=97 leaks into V5 catalog metadata and zero #ff-log harness glue exists
  const sample = getCatalogItemById("cmp-buttons-animated-cta");
  assert.equal(sample.score, undefined);
  assert.equal(sample.observedQuality, null);
  assert.ok(sample.authorPriors.estimatedCraft > 0 && sample.authorPriors.estimatedCraft <= 1);

  const items = loadAllCatalogItems({ includeAllStatuses: true });
  for (const item of items) {
    for (const rel of item.implementationEntries || []) {
      const txt = fs.readFileSync(path.join(item._absDir, rel), "utf8");
      assert.equal(txt.includes("ff-log"), false, `Forbidden #ff-log glue in ${item.id}/${rel}`);
    }
  }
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
