import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const REPO_ROOT = path.resolve(import.meta.dirname, "../..");
const CLI = path.join(REPO_ROOT, "skills/formforge/scripts/formforge.mjs");

const { rankPrototypes } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/experimentation/rank.mjs")).href
);
const { createQualityDiversityArchive } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/experimentation/archive.mjs")).href
);
const { analyzeDensity } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/perception/density.mjs")).href
);
const { analyzeAlignment } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/perception/alignment.mjs")).href
);
const { analyzeWhitespace } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/perception/whitespace.mjs")).href
);
const { analyzeVisualWeight } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/perception/weight.mjs")).href
);
const { analyzeAttentionHeuristic } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/perception/attention.mjs")).href
);
const { analyzeHierarchy } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/perception/hierarchy.mjs")).href
);
const { analyzeVisualNoise } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/perception/noise.mjs")).href
);
const { extractSiteFingerprint } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/originality/fingerprint.mjs")).href
);
const { evaluateCohortDiversity } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/originality/diversity.mjs")).href
);
const { detectDesignAntiPatterns } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/originality/anti-patterns.mjs")).href
);
const { createSurgeryScope } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/surgery/scope.mjs")).href
);
const { applyScopedPatches } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/surgery/patch.mjs")).href
);

function runCli(args) {
  return spawnSync("node", [CLI, ...args], { encoding: "utf8" });
}

describe("M10 Prototype Tournaments, Perception, Originality & Scoped Surgery", () => {
  it("renders >=3 distinct concept prototypes, ranks blinded pairs, runs ablations & run comparisons", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-m10-proto-"));
    try {
      const briefPath = path.join(dir, "brief.json");
      fs.writeFileSync(
        briefPath,
        JSON.stringify({
          id: "neural-observatory",
          rawBrief: "Build an AI inference research showcase where engineers explore architecture benchmarks and open traces.",
          primaryUserTask: "Explore architecture benchmarks",
          motionProfile: "expressive",
          stack: "vanilla",
        }),
      );

      // Run r1 (baseline)
      assert.equal(runCli(["init", "--project", dir, "--brief", briefPath, "--run", "r1", "--json"]).status, 0);
      assert.equal(runCli(["plan", "--project", dir, "--run", "r1", "--json"]).status, 0);
      assert.equal(runCli(["select", "--project", dir, "--run", "r1", "--json"]).status, 0);

      // Render >=3 prototypes in Chromium
      const protoRes = runCli(["prototype", "--project", dir, "--run", "r1", "--concept", "all", "--json"]);
      assert.equal(protoRes.status, 0, protoRes.stderr || protoRes.stdout);
      const protoJson = JSON.parse(protoRes.stdout);
      assert.ok(protoJson.renderedCount >= 3);

      // Verify ranking filters broken prototypes and creates blinded pairwise packets
      const brokenMock = {
        conceptId: "broken-overflow",
        viewportObs: { 390: { overflow: 48, mainCount: 1, surfaceFails: 0 } },
        pageErrors: [],
        screenshots: [],
      };
      const ranked = rankPrototypes([...protoJson.prototypes, brokenMock]);
      assert.equal(ranked.disqualifiedCount, 1);
      assert.ok(ranked.healthyCount >= 3);
      assert.ok(ranked.pairwisePackets.length >= 3);
      assert.equal("conceptId" in ranked.pairwisePackets[0].candidateA, false);

      // Run ablation
      for (const mech of ["dna", "selection", "procedural", "motion"]) {
        const ab = runCli(["experiment", "ablate", "--project", dir, "--run", "r1", "--mechanism", mech, "--json"]);
        assert.equal(ab.status, 0, ab.stderr || ab.stdout);
      }

      // Compile & audit r1 + r2, then run experiment compare
      assert.equal(runCli(["compile", "--project", dir, "--run", "r1", "--json"]).status, 0);
      assert.equal(runCli(["audit", "--project", dir, "--run", "r1", "--all", "--json"]).status, 3);

      assert.equal(runCli(["init", "--project", dir, "--brief", briefPath, "--run", "r2", "--json"]).status, 0);
      assert.equal(runCli(["plan", "--project", dir, "--run", "r2", "--json"]).status, 0);
      assert.equal(runCli(["select", "--project", dir, "--run", "r2", "--json"]).status, 0);
      assert.equal(runCli(["compile", "--project", dir, "--run", "r2", "--json"]).status, 0);
      assert.equal(runCli(["audit", "--project", dir, "--run", "r2", "--all", "--json"]).status, 3);

      const cmpRes = runCli(["experiment", "compare", "--project", dir, "--baseline", "r1", "--candidate", "r2", "--json"]);
      assert.equal(cmpRes.status, 0, cmpRes.stderr || cmpRes.stdout);
      const cmpJson = JSON.parse(cmpRes.stdout);
      assert.equal(cmpJson.record.baselineRef, "r1");
      assert.equal(cmpJson.record.candidateRef, "r2");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("evaluates MAP-Elites, 7 perception analyzers, cohort diversity, anti-patterns, and rollback-safe surgery", () => {
    // MAP-Elites QD Archive
    const archive = createQualityDiversityArchive({ seed: "test-qd", bins: 4 });
    archive.insert({ id: "a", densityDescriptor: 0.2, expressivenessDescriptor: 0.8, fitness: 0.7 });
    archive.insert({ id: "b", densityDescriptor: 0.2, expressivenessDescriptor: 0.8, fitness: 0.9 });
    archive.insert({ id: "c", densityDescriptor: 0.8, expressivenessDescriptor: 0.3, fitness: 0.85 });
    assert.equal(archive.entries().length, 2);
    assert.equal(archive.entries()[0].id, "b");
    assert.ok(archive.coverage() > 0);

    // 7 Perception analyzers
    const boxes = [
      { x: 40, y: 40, width: 520, height: 180, isHeading: true },
      { x: 40, y: 240, width: 200, height: 48, accent: true },
      { x: 640, y: 40, width: 420, height: 240 },
    ];
    assert.equal(analyzeDensity(boxes, { width: 1440, height: 900 }).crowded, false);
    assert.ok(analyzeAlignment(boxes).alignedRatio > 0.5);
    assert.equal(analyzeWhitespace(boxes, { width: 1440, height: 900 }).starved, false);
    assert.equal(analyzeVisualWeight(boxes, { width: 1440, height: 900 }).metric, "visual-weight");
    const att = analyzeAttentionHeuristic(boxes, { width: 1440, height: 900 });
    assert.equal(att.isEyeTracking, false);
    assert.equal(att.method, "heuristic-salience-proxy");
    assert.equal(analyzeHierarchy({ h1Px: 56, h2Px: 28, bodyPx: 16 }).clearContrast, true);
    assert.equal(analyzeVisualNoise({ distinctColors: 12, distinctFonts: 2, badgeCount: 1 }).noisy, true);

    // Originality diversity & anti-patterns
    const fp1 = extractSiteFingerprint({ brief: { domain: "ai", experienceArchetype: "marketing" }, backgroundPlan: { selectedBackgroundId: "bg-1" } });
    const fp2 = extractSiteFingerprint({ brief: { domain: "finance", experienceArchetype: "application" }, backgroundPlan: { selectedBackgroundId: "bg-2" } });
    const div = evaluateCohortDiversity([fp1, fp2]);
    assert.equal(div.diverse, true);
    assert.equal(evaluateCohortDiversity([fp1, { ...fp1 }], { maxAllowedSimilarity: 0.85 }).diverse, false);
    assert.equal(detectDesignAntiPatterns({ snapshot: { bodyText: "The future is now!" } }).clean, false);

    // Scoped surgery with protected files, protected selectors, and rollback
    const proj = fs.mkdtempSync(path.join(os.tmpdir(), "ff-m10-surg-"));
    try {
      fs.writeFileSync(path.join(proj, "hero.html"), `<main><button data-ff-trigger="true">Old CTA</button></main>`);
      fs.writeFileSync(path.join(proj, "legal.html"), `<p>Protected Legal Copy</p>`);
      const scope = createSurgeryScope({
        projectRoot: proj,
        allowedFiles: ["hero.html"],
        protectedFiles: ["legal.html"],
        protectedSelectors: ["data-ff-trigger"],
      });

      const okRes = applyScopedPatches({
        scope,
        patches: [{ file: "hero.html", target: "Old CTA", replacement: "New Grounded CTA" }],
      });
      assert.equal(okRes.diff.changedCount, 1);
      assert.equal(okRes.diff.untouchedCount, 1);

      // Out-of-scope write rejected
      assert.throws(() => applyScopedPatches({ scope, patches: [{ file: "legal.html", content: "hacked" }] }));
      // Protected selector deletion triggers rollback
      assert.throws(() =>
        applyScopedPatches({
          scope,
          patches: [{ file: "hero.html", target: `data-ff-trigger="true"`, replacement: `data-none="1"` }],
        }),
      );
      assert.ok(fs.readFileSync(path.join(proj, "hero.html"), "utf8").includes("New Grounded CTA"));
      assert.equal(fs.readFileSync(path.join(proj, "legal.html"), "utf8"), "<p>Protected Legal Copy</p>");
    } finally {
      fs.rmSync(proj, { recursive: true, force: true });
    }
  });
});
