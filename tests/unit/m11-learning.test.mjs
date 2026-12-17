import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");

const { appendExperimentLedger, readExperimentLedger } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/learning/ledger.mjs")).href
);
const {
  recordProjectPreference,
  recordPositiveMechanism,
  recordNegativeAntiPattern,
  loadProjectMemory,
} = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/learning/memory.mjs")).href
);
const { classifyFailureRootCause, evaluateImprovementStopCondition } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/learning/regressions.mjs")).href
);
const { evaluateCatalogPromotion, evaluateSkillPromotion, createRetirementProposal } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/learning/proposals.mjs")).href
);
const { evaluateGeneralization } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/learning/generalize.mjs")).href
);
const { SKILL_ROOT } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/core/paths.mjs")).href
);

describe("M11 Learning Loop, Project Memory Isolation, Root-Cause & Promotion Gates", () => {
  it("appends validated experiment ledger records without deleting failures and isolates project memory from SKILL_ROOT", () => {
    const proj = fs.mkdtempSync(path.join(os.tmpdir(), "ff-m11-"));
    try {
      const ledgerPath = path.join(proj, ".formforge/memory/ledger.jsonl");
      appendExperimentLedger(ledgerPath, {
        schemaVersion: "5.0.0",
        id: "exp-1",
        hypothesis: "DNA conditioning improves font pairing alignment",
        fixedInputs: { briefId: "b1" },
        variable: "dna-type",
        baselineRef: "r1",
        candidateRef: "r2",
        metrics: { passDelta: 2 },
        uncertainty: { sampleSize: 1 },
        costs: { bytes: 0 },
        artifacts: ["reports/findings.json"],
        outcome: "REGRESSED",
        promotionDecision: "REVERT",
      });
      appendExperimentLedger(ledgerPath, {
        schemaVersion: "5.0.0",
        id: "exp-2",
        hypothesis: "Scoped geometry token fix resolves mobile sharp corner",
        fixedInputs: { briefId: "b1" },
        variable: "geometry-token",
        baselineRef: "r2",
        candidateRef: "r3",
        metrics: { passDelta: 1 },
        uncertainty: { sampleSize: 1 },
        costs: { bytes: 0 },
        artifacts: ["reports/findings.json"],
        outcome: "IMPROVED",
        promotionDecision: "PROMOTE",
      });

      const entries = readExperimentLedger(ledgerPath);
      assert.equal(entries.length, 2);
      assert.equal(entries[0].outcome, "REGRESSED");
      assert.equal(entries[1].outcome, "IMPROVED");

      // Project memory writes cleanly to <project>/.formforge/memory/
      recordProjectPreference(proj, { key: "motionProfile", value: "quiet" });
      recordPositiveMechanism(proj, { assetId: "bg-fine-grid", domain: "devtools" });
      recordNegativeAntiPattern(proj, { patternId: "generic-purple-neon", reason: "Clashes with architectural brief" });
      const mem = loadProjectMemory(proj);
      assert.equal(mem.preferences.length, 1);
      assert.equal(mem.positiveMechanisms.length, 1);
      assert.equal(mem.negativeAntiPatterns.length, 1);

      // Refuses mutating installed SKILL_ROOT directly
      assert.throws(() => recordProjectPreference(SKILL_ROOT, { key: "hack", value: true }), /Refusing to mutate installed SKILL_ROOT/);
    } finally {
      fs.rmSync(proj, { recursive: true, force: true });
    }
  });

  it("classifies root-cause subsystems and enforces max iterations (10) & stagnant stop (3)", () => {
    assert.equal(classifyFailureRootCause({ inspectorId: "visual/geometry", ruleId: "UI-002" }).subsystem, "adapter");
    assert.equal(classifyFailureRootCause({ inspectorId: "behavior/motion", ruleId: "MOT-002" }).subsystem, "motion");
    assert.equal(classifyFailureRootCause({ inspectorId: "static/artifacts", ruleId: "ROUTE-001" }).subsystem, "routing");

    // 3 consecutive non-improving stops early
    const stopStagnant = evaluateImprovementStopCondition([
      { outcome: "IMPROVED" },
      { outcome: "NEUTRAL" },
      { outcome: "REGRESSED" },
      { outcome: "NEUTRAL" },
    ]);
    assert.equal(stopStagnant.shouldStop, true);
    assert.equal(stopStagnant.consecutiveNonImproving, 3);

    // 10 iterations cap stops even with improvements
    const stopCap = evaluateImprovementStopCondition(Array.from({ length: 10 }, () => ({ outcome: "IMPROVED" })));
    assert.equal(stopCap.shouldStop, true);
  });

  it("blocks holdout leakage, threshold weakening, and single-brief overfitting while passing generalizable multi-brief promotions", () => {
    const validCand = { validationStatus: "experimental", provenance: { license: "MIT" } };
    const goodEvidence = {
      hashVerified: true,
      deterministicTestsPassed: true,
      browserDemoPassed: true,
      isAestheticChange: false,
      distinctBriefCount: 2,
      usedHoldoutData: false,
    };
    assert.equal(evaluateCatalogPromotion(validCand, goodEvidence).approved, true);
    assert.equal(evaluateCatalogPromotion(validCand, { ...goodEvidence, usedHoldoutData: true }).approved, false);
    assert.equal(evaluateCatalogPromotion(validCand, { ...goodEvidence, distinctBriefCount: 1 }).approved, false);

    assert.equal(
      evaluateSkillPromotion({ mandatoryFailures: 0, regressions: 0, pairedOrAblationVerified: true, weakensThresholdsOrAssertions: false }).approved,
      true,
    );
    assert.equal(
      evaluateSkillPromotion({ mandatoryFailures: 0, regressions: 0, pairedOrAblationVerified: true, weakensThresholdsOrAssertions: true }).approved,
      false,
    );

    assert.equal(createRetirementProposal({ assetId: "old-btn", replacementId: null, reason: "old", migrationNotes: "none" }).valid, false);
    assert.equal(
      createRetirementProposal({ assetId: "old-btn", replacementId: "ff-btn-tactile", reason: "Superseded duplicate", migrationNotes: "Replace ff-btn-old -> ff-btn-tactile" }).valid,
      true,
    );

    // Generalization requires >=2 dissimilar briefs & domains with zero regressions
    assert.equal(
      evaluateGeneralization([
        { briefId: "b1", domain: "ai", outcome: "IMPROVED", mandatoryFailures: 0 },
      ]).generalizes,
      false,
    );
    assert.equal(
      evaluateGeneralization([
        { briefId: "b1", domain: "ai", outcome: "IMPROVED", mandatoryFailures: 0 },
        { briefId: "b2", domain: "finance", outcome: "IMPROVED", mandatoryFailures: 0 },
      ]).generalizes,
      true,
    );
  });
});
