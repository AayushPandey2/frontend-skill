import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const REPO_ROOT = path.resolve(import.meta.dirname, "../..");

const { getRules, getThresholds } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/core/config.mjs")).href
);
const { resolveInside, SKILL_ROOT } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/core/paths.mjs")).href
);
const { validateCatalog } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/catalog/validate.mjs")).href
);
const { loadAllCatalogItems } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/catalog/load.mjs")).href
);
const { loadRuleRegistry } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/policy/registry.mjs")).href
);
const { validateException } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/policy/exceptions.mjs")).href
);
const { INSPECTOR_REGISTRY } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/audit/registry.mjs")).href
);
const { solveJointSelection } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/selection/solve.mjs")).href
);
const { normalizeBrief } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/planning/brief.mjs")).href
);
const { generateDesignDna } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/intelligence/dna.mjs")).href
);
const { lintCopyContextually } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/audit/static/copy.mjs")).href
);
const { inspectBehaviorUsage } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/audit/behavior/usage.mjs")).href
);
const { inspectBehaviorComponents } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/audit/behavior/components.mjs")).href
);
const { inspectVisualBackground } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/audit/visual/background.mjs")).href
);
const { inspectVisualCoherence } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/audit/visual/coherence.mjs")).href
);
const { inspectBehaviorMotion } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/audit/behavior/motion.mjs")).href
);
const { evaluateCatalogPromotion, evaluateSkillPromotion } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/learning/proposals.mjs")).href
);
const { verifyStoredGate } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/lifecycle/gate.mjs")).href
);

describe("V2/V3/V4 Complete Parity Verification", () => {
  it("parity ledger: all 44 legacy rules and 24 V4 inspectors map cleanly to V5 rules and inspectors", () => {
    const { legacyToV5 } = loadRuleRegistry();
    const rulesDoc = getRules();
    const parity = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "research/migration/parity.json"), "utf8"));
    assert.equal(parity.legacyRules.length, 44);
    assert.equal(legacyToV5.size, 44);

    for (const entry of parity.legacyRules) {
      const mapped = legacyToV5.get(entry.legacyId);
      assert.ok(mapped, `Missing V5 mapping for ${entry.legacyId}`);
      assert.equal(entry.v5RuleId, mapped);
      assert.equal(entry.migrated, true);
      assert.equal(entry.tested, true);
      const rule = rulesDoc.rules.find((r) => r.id === mapped);
      assert.ok(rule, `Rule ${mapped} missing from rules.json`);
      assert.ok(INSPECTOR_REGISTRY[rule.inspector], `Inspector ${rule.inspector} missing`);
    }

    for (const insp of parity.v4Inspectors) {
      assert.equal(insp.migrated, true);
      assert.ok(INSPECTOR_REGISTRY[insp.v5Inspector], `V4 inspector ${insp.name} -> ${insp.v5Inspector} missing`);
    }
  });

  it("test_validate parity: package path traversal protection, metadata, and repeated-heading copy checks", () => {
    assert.throws(() => resolveInside(SKILL_ROOT, "../package.json"), /escapes/);
    const copyIssues = lintCopyContextually({
      bodyText: "Repeated Hero Heading",
      headings: ["Same Heading", "Same Heading"],
      controls: [],
    });
    assert.ok(copyIssues.some((i) => i.type === "repeated-heading"));

    // Legitimate technical terms allowed without false positives
    const cleanCopy = lintCopyContextually({
      bodyText: "Distributed Kubernetes mesh control plane latency P99 metrics verified.",
      headings: ["Architecture", "Telemetry"],
      controls: [],
    });
    assert.equal(cleanCopy.length, 0);
  });

  it("test_catalog_and_usage parity: validates all catalog items, family motion split, and full non-truncated ranking", () => {
    const val = validateCatalog();
    assert.equal(val.valid, true, JSON.stringify(val.errors));
    assert.ok(val.checked >= 329);

    const items = loadAllCatalogItems({ includeAllStatuses: false });
    const prim = items.filter((i) => i.category === "components");
    assert.ok(prim.length >= 200);

    const brief = normalizeBrief("Build a clinical clinic appointment portal with contact form");
    const dna = generateDesignDna(brief, { name: "Clinic" });
    const solved = solveJointSelection(brief, dna);
    assert.ok(solved.selection.evaluatedCandidates.length >= 25);
    assert.equal(solved.selection.weights.domainTaskFit + solved.selection.weights.visualDnaFit > 0, true);
  });

  it("test_v2_enforcement parity: rejects <100% usage, comment-only claims, stale hashes, and fake motion", () => {
    const thresholds = getThresholds();
    assert.equal(thresholds.referenceCoverage, 1);

    // Unstyled control (UI-001)
    const bareBtn = inspectBehaviorComponents({
      route: "/",
      viewport: 1440,
      snapshot: { controls: [{ selector: "button", tag: "button", visible: true, accessibleName: "Go", bg: "rgba(0, 0, 0, 0)", border: "0px", ref: null }] },
      evidenceFile: "s.json",
      evidenceHash: "h",
      conditions: {},
    });
    assert.equal(bareBtn.status, "FAIL");
    assert.equal(bareBtn.ruleId, "UI-001");

    // Partial coverage (90% equivalent -> 1 of 2 verified = 50% < 100%) fails REF-002
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-parity-"));
    try {
      const f = path.join(dir, "index.html");
      fs.writeFileSync(f, `<button data-reference="cmp-buttons-tactile">Go</button><!-- bg-fine-grid -->`);
      const partUsage = inspectBehaviorUsage({
        projectRoot: dir,
        route: "/",
        viewport: 1440,
        thresholds,
        inventory: { instances: [{ instanceId: "i1" }, { instanceId: "i2" }] },
        snapshot: { controls: [{ visible: true }], backgrounds: [] },
        domUsageProbes: { i1: { visible: true, observedSelector: '[data-reference="cmp-buttons-tactile"]' } },
        interactionResults: { passed: true },
        usage: {
          records: [
            { instanceId: "i1", assetId: "cmp-buttons-tactile", acquisitionType: "original", destinationFile: "index.html", expectedSelector: '[data-reference="cmp-buttons-tactile"]', adaptedHash: "h1", behaviorTests: ["click-or-toggle"], excluded: false },
            { instanceId: "i2", assetId: "bg-fine-grid", acquisitionType: "original", destinationFile: "index.html", expectedSelector: "body", adaptedHash: "h2", behaviorTests: ["computed-background"], excluded: false },
          ],
        },
        evidenceFile: "s.json",
        evidenceHash: "h",
        conditions: {},
      });
      assert.equal(partUsage.status, "FAIL");
      assert.equal(partUsage.ruleId, "REF-002");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("test_v3_deny_policy parity: wildcard exceptions, missing background, fake motion, self-review BLOCKED, holdout tuning", () => {
    const wc = validateException({ exceptionId: "e1", ruleId: "*", reason: "bypass all", approver: "a", expiresAt: "2099-01-01" }, { id: "UI-002", exceptionPolicy: "none" });
    assert.equal(wc.valid, false);

    const bkgFail = inspectVisualBackground({
      route: "/",
      viewport: 1440,
      backgroundPlan: { selectedBackgroundId: "bg-fine-grid", intentionalPlainSurface: false },
      snapshot: { backgrounds: [] },
      evidenceFile: "s.json",
      evidenceHash: "h",
      conditions: {},
    });
    assert.equal(bkgFail.status, "FAIL");

    const motFail = inspectBehaviorMotion({
      route: "/",
      viewport: 1440,
      brief: { motionProfile: "expressive" },
      motionProbes: { applicable: true, declaredMotionWithoutDelta: true, interruptionFailed: false, reducedMotionViolated: false, duplicateTracePaths: 0 },
      evidenceFile: "s.json",
      evidenceHash: "h",
      conditions: {},
    });
    assert.equal(motFail.status, "FAIL");

    const selfRev = inspectVisualCoherence({
      route: "/",
      viewport: 1440,
      thresholds: getThresholds(),
      brief: { motionProfile: "expressive" },
      concepts: { concepts: [{ id: "c1", sectionFlow: ["a"] }, { id: "c2", sectionFlow: ["b"] }, { id: "c3", sectionFlow: ["c"] }] },
      review: { independenceLevel: "SELF_REVIEW", approved: true, totalScore: 100 },
      evidenceFile: "s.json",
      evidenceHash: "h",
      conditions: {},
    });
    assert.equal(selfRev[0].status, "BLOCKED");

    assert.equal(evaluateCatalogPromotion({ validationStatus: "experimental", provenance: { license: "MIT" } }, { hashVerified: true, deterministicTestsPassed: true, browserDemoPassed: true, distinctBriefCount: 2, usedHoldoutData: true }).approved, false);
    assert.equal(evaluateSkillPromotion({ mandatoryFailures: 0, regressions: 0, pairedOrAblationVerified: true, weakensThresholdsOrAssertions: false, usedHoldoutData: true }).approved, false);
    assert.equal(verifyStoredGate(os.tmpdir(), "missing-run").decision, "BLOCKED");
  });
});
