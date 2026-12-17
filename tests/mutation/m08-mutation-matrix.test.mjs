import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL, fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");
const CLI = path.join(REPO_ROOT, "skills/formforge/scripts/formforge.mjs");

const { runAudit } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/audit/runner.mjs")).href
);
const { getInspector, INSPECTOR_REGISTRY } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/audit/registry.mjs")).href
);
const { getRules, getThresholds, getProfiles } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/core/config.mjs")).href
);
const { solveJointSelection } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/selection/solve.mjs")).href
);
const { getNormalizedWeights } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/selection/score.mjs")).href
);
const { checkSiblingCompatibility } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/selection/compatibility.mjs")).href
);
const { normalizeBrief } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/planning/brief.mjs")).href
);
const { generateDesignDna } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/intelligence/dna.mjs")).href
);
const { computeStructuralFingerprint, inspectQualityOriginality } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/audit/quality/originality.mjs")).href
);
const { inspectBehaviorEffects } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/audit/behavior/effects.mjs")).href
);
const { inspectVisualCoherence } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/audit/visual/coherence.mjs")).href
);

function buildBaselineFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-mut-"));
  const briefPath = path.join(dir, "brief.json");
  fs.writeFileSync(
    briefPath,
    JSON.stringify({
      id: "kinetic-studio",
      rawBrief: "Build an architectural studio landing page where clients trigger an interactive dossier drawer.",
      primaryUserTask: "Trigger interactive dossier drawer",
      stack: "vanilla",
    }),
  );
  for (const args of [
    ["init", "--project", dir, "--brief", briefPath, "--run", "m1", "--json"],
    ["plan", "--project", dir, "--run", "m1", "--json"],
    ["select", "--project", dir, "--run", "m1", "--json"],
    ["compile", "--project", dir, "--run", "m1", "--json"],
  ]) {
    const r = spawnSync("node", [CLI, ...args], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr || r.stdout);
  }
  return dir;
}

describe("M08 12-Category Mutation Matrix & Baseline Defect Reproductions", () => {
  it("Category 1: Selection truncation, incompatible siblings, and weight invariants fail closed", () => {
    const brief = normalizeBrief("Build a developer telemetry tool");
    const dna = generateDesignDna(brief, { name: "Tel" });
    const solved = solveJointSelection(brief, dna);
    assert.ok(solved.selection.evaluatedCandidates.length >= 20);
    assert.ok(solved.selection.chosenCombination.items.length >= 4);
    const weights = getNormalizedWeights("quiet");
    const sum = Object.values(weights).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 1e-6);

    const compat = checkSiblingCompatibility(
      { id: "a", category: "foundations", paletteSupport: ["light"], geometry: "sharp" },
      [{ id: "b", category: "backgrounds", paletteSupport: ["dark"], geometry: "pill" }],
    );
    assert.equal(compat.compatible, false);
    assert.ok(compat.conflicts.length >= 1);
  });

  it("Categories 2, 3, 4, 5, 6, 7, 8, 10, 11: Live browser audit catches mutated defects by exact intended ruleId", async () => {
    const dir = buildBaselineFixture();
    const runRoot = path.join(dir, ".formforge/runs/m1");
    const htmlPath = path.join(dir, "dist/index.html");
    const tokensPath = path.join(dir, "dist/design-tokens.css");
    const usagePath = path.join(runRoot, "build/usage.json");
    const bgPlanPath = path.join(runRoot, "plan/background-plan.json");

    try {
      // Positive baseline control across all 5 canonical viewports
      const baseRes = await runAudit({
        projectRoot: dir,
        runId: "m1",
        inspect: "artifacts,source,dependencies,provenance,copy,layout,type,color,geometry,background,icons,components,usage,interactions,states,motion,accessibility,responsive,performance,resilience,capture,verify",
      });
      assert.equal(baseRes.summary.fail, 0, JSON.stringify(baseRes.findings.filter((f) => f.status === "FAIL")));
      assert.equal(baseRes.usageCoverage, 1);

      // Missing canonical viewports must fail quality/responsive
      const missingVp = await runAudit({
        projectRoot: dir,
        runId: "m1",
        inspect: "quality/responsive",
        viewports: [1440],
      });
      assert.equal(missingVp.findings[0].ruleId, "RESP-001");
      assert.equal(missingVp.findings[0].status, "FAIL");

      const origHtml = fs.readFileSync(htmlPath, "utf8");
      const origTokens = fs.readFileSync(tokensPath, "utf8");
      const origUsage = fs.readFileSync(usagePath, "utf8");
      const origBgPlan = fs.readFileSync(bgPlanPath, "utf8");

      // Cat 2: Remove background plan -> BKG-001 (visual/background)
      fs.rmSync(bgPlanPath);
      const mutBg = await runAudit({ projectRoot: dir, runId: "m1", inspect: "visual/background", viewports: [1440] });
      assert.equal(mutBg.findings[0].ruleId, "BKG-001");
      assert.equal(mutBg.findings[0].status, "FAIL");
      fs.writeFileSync(bgPlanPath, origBgPlan);

      // Cat 3a: Wrong adapted SHA-256 hash -> REF-003 (static/provenance)
      const mutatedUsage = JSON.parse(origUsage);
      mutatedUsage.records[0].adaptedHash = "0".repeat(64);
      fs.writeFileSync(usagePath, JSON.stringify(mutatedUsage, null, 2));
      const mutHash = await runAudit({ projectRoot: dir, runId: "m1", inspect: "static/provenance,behavior/usage", viewports: [1440] });
      assert.equal(mutHash.findings.find((f) => f.inspectorId === "static/provenance").status, "FAIL");
      assert.equal(mutHash.findings.find((f) => f.inspectorId === "behavior/usage").status, "FAIL");

      // Cat 3b: Partial 50% (<100%) / hidden dummy node -> REF-002 fails (fixes 90% vs 100% baseline defect)
      fs.writeFileSync(usagePath, origUsage);
      fs.writeFileSync(
        htmlPath,
        origHtml.replace('<div class="ff-cta-wrap"', '<div class="ff-cta-wrap" style="display:none"'),
      );
      const mutDummy = await runAudit({ projectRoot: dir, runId: "m1", inspect: "behavior/usage", viewports: [1440] });
      assert.equal(mutDummy.findings[0].ruleId, "REF-002");
      assert.equal(mutDummy.findings[0].status, "FAIL");
      assert.ok(mutDummy.usageCoverage < 1);
      fs.writeFileSync(htmlPath, origHtml);

      // Cat 4a: Empty required assertions & invalid task ID -> FUNC-001 fails closed (baseline defect)
      const mutEmptyAssert = await runAudit({
        projectRoot: dir,
        runId: "m1",
        inspect: "behavior/interactions",
        viewports: [1440],
        requiredAssertions: [],
        taskId: "nonexistent-task-id",
      });
      assert.equal(mutEmptyAssert.findings[0].ruleId, "FUNC-001");
      assert.equal(mutEmptyAssert.findings[0].status, "FAIL");
      const issues = mutEmptyAssert.findings[0].observed.issues.map((i) => i.issue);
      assert.ok(issues.includes("empty-required-assertions"));
      assert.ok(issues.includes("invalid-task-id"));

      // Cat 4b: Stuck loading state -> UI-003 fails & unstyled button -> UI-001 & missing alt -> MED-001
      fs.writeFileSync(
        htmlPath,
        origHtml
          .replace("</body>", '<div aria-busy="true">Loading...</div><img src="missing.png"></body>')
          .replace('id="main-content">', 'id="main-content"><button type="button" style="background:transparent;border:0px"></button>'),
      );
      const mutUi = await runAudit({
        projectRoot: dir,
        runId: "m1",
        inspect: "behavior/states,behavior/components,visual/media",
        viewports: [1440],
      });
      assert.equal(mutUi.findings.find((f) => f.inspectorId === "behavior/states").ruleId, "UI-003");
      assert.equal(mutUi.findings.find((f) => f.inspectorId === "behavior/states").status, "FAIL");
      assert.equal(mutUi.findings.find((f) => f.inspectorId === "behavior/components").status, "FAIL");
      assert.equal(mutUi.findings.find((f) => f.inspectorId === "visual/media").ruleId, "MED-001");
      assert.equal(mutUi.findings.find((f) => f.inspectorId === "visual/media").status, "FAIL");

      // Cat 6 & 7: Horizontal overflow at 320, skipped heading level, placeholder copy, low contrast
      fs.writeFileSync(
        htmlPath,
        origHtml
          .replace("</style>", ".wide-break{width:900px;}</style>")
          .replace("<h1>", '<h1 style="background:#eee;color:#e5e5e5">')
          .replace("</h2>", "</h2><h4>Skipped</h4><div class=\"wide-break\">Lorem ipsum world's first</div>"),
      );
      const mutLayoutCopy = await runAudit({
        projectRoot: dir,
        runId: "m1",
        inspect: "quality/responsive,visual/layout,static/copy,visual/color",
        viewports: [320],
      });
      assert.equal(mutLayoutCopy.findings.find((f) => f.inspectorId === "quality/responsive").status, "FAIL");
      assert.equal(mutLayoutCopy.findings.find((f) => f.inspectorId === "visual/layout").status, "FAIL");
      assert.equal(mutLayoutCopy.findings.find((f) => f.inspectorId === "static/copy").status, "FAIL");
      assert.equal(mutLayoutCopy.findings.find((f) => f.inspectorId === "visual/color").status, "FAIL");

      // Cat 8: Fake motion without delta & unreduced reduced-motion
      fs.writeFileSync(
        htmlPath,
        origHtml.replace(
          "</body>",
          '<div data-ff-fake-motion="true" data-ff-unreduced="true" style="transition: opacity 0.6s linear"></div></body>',
        ),
      );
      const mutMotion = await runAudit({
        projectRoot: dir,
        runId: "m1",
        inspect: "behavior/motion",
        viewports: [1440],
      });
      assert.equal(mutMotion.findings[0].ruleId, "MOT-002");
      assert.equal(mutMotion.findings[0].status, "FAIL");
      fs.writeFileSync(htmlPath, origHtml);

      // Cat 11: Malformed JSON artifact caught by static/artifacts -> REF-001
      const irPath = path.join(runRoot, "plan/design-ir.json");
      const origIr = fs.readFileSync(irPath, "utf8");
      fs.writeFileSync(irPath, "{broken-json");
      const mutJson = await runAudit({ projectRoot: dir, runId: "m1", inspect: "static/artifacts", viewports: [1440] });
      assert.equal(mutJson.findings[0].ruleId, "REF-001");
      assert.equal(mutJson.findings[0].status, "FAIL");
      fs.writeFileSync(irPath, origIr);

      // Restore clean tokens
      fs.writeFileSync(tokensPath, origTokens);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("Categories 8b, 9, 10, 11, 12: WebGL budget, cloned fingerprint, self-review BLOCKED, evidence tampering, unknown inspector & policy checks", () => {
    const thresholds = getThresholds();
    const profiles = getProfiles();
    const rules = getRules().rules;

    // Every rule in rules.json maps cleanly to an existing inspector in INSPECTOR_REGISTRY
    for (const r of rules) {
      assert.ok(INSPECTOR_REGISTRY[r.inspector], `Rule ${r.id} maps to unknown inspector ${r.inspector}`);
    }

    // Policy invariant: nonWaivableKeys cannot overlap allowedThresholdOverrides
    for (const nw of profiles.nonWaivableKeys) {
      assert.ok(!profiles.allowedThresholdOverrides.includes(nw), `Non-waivable threshold ${nw} in allowedThresholdOverrides`);
    }

    // Cat 8b: Excessive WebGL contexts
    const fxFail = inspectBehaviorEffects({
      route: "/",
      viewport: 1440,
      thresholds,
      motionProfileSpec: profiles.motionProfiles.immersive,
      snapshot: { canvasCount: 5, webglContexts: 5 },
      evidenceFile: "s.json",
      evidenceHash: "h",
      conditions: {},
    });
    assert.equal(fxFail.ruleId, "FX-001");
    assert.equal(fxFail.status, "FAIL");

    // Cat 9: Cloned fingerprint -> ORI-001 FAIL, and self-review -> BLOCKED (never fake PASS)
    const fpCtx = {
      route: "/",
      viewport: 1440,
      thresholds,
      brief: { domain: "ai", experienceArchetype: "marketing" },
      ir: { nodes: [{ role: "section", region: "hero" }] },
      snapshot: { headings: ["Hi"], controls: [{ visible: true }], bodyFont: "Inter" },
      backgroundPlan: { selectedId: "bg-fine-grid" },
      tokens: { dtcg: { color: { background: { $value: "#fff" } } } },
      evidenceFile: "s.json",
      evidenceHash: "h",
      conditions: {},
    };
    const fp = computeStructuralFingerprint(fpCtx);
    const clonedOri = inspectQualityOriginality({ ...fpCtx, cohortFingerprints: [fp.hash] });
    assert.equal(clonedOri.ruleId, "ORI-001");
    assert.equal(clonedOri.status, "FAIL");

    const selfBlockedCoh = inspectVisualCoherence({
      ...fpCtx,
      concepts: { concepts: [{ id: "c1", sectionFlow: ["a"] }, { id: "c2", sectionFlow: ["b"] }, { id: "c3", sectionFlow: ["c"] }] },
      review: { independenceLevel: "self", approved: true, totalScore: 99 },
    });
    assert.equal(selfBlockedCoh[0].status, "BLOCKED");

    // Cat 10: Evidence tampering / overwritten screenshot duplicate path
    const evVerifyFail = getInspector("evidence/verify")({
      route: "/",
      viewport: 1440,
      runRoot: os.tmpdir(),
      evidenceFile: "missing.json",
      evidenceHash: "h",
      screenshots: [{ path: "/nonexistent/page.png", sha256: "abc" }],
      conditions: {},
    });
    assert.equal(evVerifyFail.ruleId, "AUD-001");
    assert.equal(evVerifyFail.status, "FAIL");

    const evCapDup = getInspector("evidence/capture")({
      route: "/",
      viewport: 1440,
      evidenceFile: "s.json",
      evidenceHash: "h",
      screenshots: [
        { path: CLI, sha256: "a" },
        { path: CLI, sha256: "a" },
      ],
      conditions: {},
    });
    assert.equal(evCapDup.status, "FAIL");

    // Cat 10b & 11: Unknown inspector CLI fails closed with exit code 2 (BAD_ARGS)
    const badInspectCli = spawnSync("node", [CLI, "audit", "--project", os.tmpdir(), "--run", "m1", "--inspect", "does-not-exist", "--json"], {
      encoding: "utf8",
    });
    assert.equal(badInspectCli.status, 2);

    // Cat 12: Rule LEARN-001 exists in policy registry with required cohort-manifest evidence
    const learnRule = rules.find((r) => r.id === "LEARN-001");
    assert.ok(learnRule);
    assert.ok(learnRule.requiredEvidence.includes("cohort-manifest"));
  });
});
