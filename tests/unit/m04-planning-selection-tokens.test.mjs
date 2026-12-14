import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";

import { SKILL_ROOT } from "../../skills/formforge/scripts/lib/core/paths.mjs";
import { normalizeBrief } from "../../skills/formforge/scripts/lib/planning/brief.mjs";
import { generateDesignDna } from "../../skills/formforge/scripts/lib/intelligence/dna.mjs";
import { buildKnowledgeGraph, validateKnowledgeGraph } from "../../skills/formforge/scripts/lib/intelligence/graph.mjs";
import { loadAllCatalogItems } from "../../skills/formforge/scripts/lib/catalog/load.mjs";
import { solveJointSelection } from "../../skills/formforge/scripts/lib/selection/solve.mjs";
import { buildTokenSystem, resolveDtcgAliases } from "../../skills/formforge/scripts/lib/tokens/export.mjs";

const CLI = path.join(SKILL_ROOT, "scripts/formforge.mjs");

test("brief normalization separates domain from archetype and records explicit unknowns", () => {
  const b = normalizeBrief("Financial treasury dashboard for institutional analysts. Filter ledger entries and inspect audit log.");
  assert.equal(b.domain, "finance");
  assert.equal(b.experienceArchetype, "application");
  assert.equal(b.motionProfile, "quiet");
  assert.ok(b.knownUnknowns.includes("client-photography-not-supplied"));
});

test("knowledge graph validates symmetric edges and rejects requires cycles", () => {
  const items = loadAllCatalogItems();
  const g = buildKnowledgeGraph(items);
  const res = validateKnowledgeGraph(g);
  assert.equal(res.valid, true);
  assert.ok(res.nodeCount >= 300);

  const cyclicGraph = {
    nodes: new Map([["a", {}], ["b", {}]]),
    edges: [
      { from: "a", to: "b", type: "requires" },
      { from: "b", to: "a", type: "requires" },
    ],
  };
  assert.throws(() => validateKnowledgeGraph(cyclicGraph), /Cycle detected/);
});

test("joint solver evaluates all candidates deterministically without truncation or score clamping", () => {
  const items = loadAllCatalogItems();
  const brief = normalizeBrief("Architecture monograph studio showcasing spatial timber work and material boards.");
  const dna = generateDesignDna(brief);

  const resA = solveJointSelection(brief, dna, { items, seed: "seed-1" });
  const resB = solveJointSelection(brief, dna, { items: [...items].reverse(), seed: "seed-1" });

  assert.deepEqual(
    resA.selection.chosenCombination.items.map((x) => x.id),
    resB.selection.chosenCombination.items.map((x) => x.id),
  );
  assert.ok(resA.concepts.concepts.length >= 3);
  const buttonEvals = resA.selection.evaluatedCandidates.filter((c) => c.family === "buttons");
  assert.equal(buttonEvals.length, items.filter((x) => x.family === "buttons").length);
  assert.ok(buttonEvals.every((c) => c.weightedScore > 0 && c.weightedScore <= 1));
  assert.equal(resA.backgroundPlan.evaluatedCount, items.filter((x) => x.category === "backgrounds").length);
});

test("hard eligibility filters precede ranking and trigger research escalation", () => {
  const items = loadAllCatalogItems();
  const brief = normalizeBrief({ rawBrief: "Developer API docs", stack: "angular" });
  const dna = generateDesignDna(brief);
  const res = solveJointSelection(brief, dna, { items });
  assert.ok(res.selection.researchEscalations.length > 0);
  assert.ok(res.selection.evaluatedCandidates.every((c) => !c.eligible && c.ineligibleReasons.includes("unsupported-adapter:angular")));
});

test("DTCG token system detects circular aliases and passes AA contrast checks", () => {
  assert.throws(
    () => resolveDtcgAliases({ a: { $value: "{b}" }, b: { $value: "{a}" } }),
    /Circular DTCG token alias/,
  );

  const items = loadAllCatalogItems();
  const brief = normalizeBrief("AI infrastructure workbench for engineers. Inspect trace routes.");
  const dna = generateDesignDna(brief);
  const solved = solveJointSelection(brief, dna, { items });
  const tokens = buildTokenSystem(solved.chosenItems, dna);
  assert.equal(tokens.contrastChecks.aaPass, true);
  assert.ok(tokens.css.includes("--ff-radius:"));
});

test("CLI init -> plan -> select -> export tokens executes end to end", (t) => {
  const proj = mkdtempSync(path.join(tmpdir(), "ff-m04-proj-"));
  t.after(() => rmSync(proj, { recursive: true, force: true }));

  const briefFile = path.join(proj, "input-brief.json");
  fs.writeFileSync(briefFile, JSON.stringify({
    rawBrief: "Botanical studio portfolio and seasonal specimen archive. Explore works.",
    motionProfile: "expressive",
  }));

  const runId = "run-m04-test";
  for (const args of [
    ["init", "--project", proj, "--run", runId, "--brief", briefFile, "--json"],
    ["plan", "--project", proj, "--run", runId, "--json"],
    ["select", "--project", proj, "--run", runId, "--json"],
    ["export", "tokens", "--project", proj, "--run", runId, "--out", path.join(proj, "tokens.dtcg.json"), "--json"],
  ]) {
    const r = spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8" });
    assert.equal(r.status, 0, `${args[0]} failed: ${r.stderr}`);
  }
  assert.ok(fs.existsSync(path.join(proj, "tokens.dtcg.json")));
  assert.ok(fs.existsSync(path.join(proj, ".formforge/runs", runId, "plan/background-plan.json")));
});
