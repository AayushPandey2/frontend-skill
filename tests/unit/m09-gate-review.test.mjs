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

const { assertValidTransition } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/lifecycle/state.mjs")).href
);
const { withWorkspaceLock } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/lifecycle/locks.mjs")).href
);
const { beginRepairRound } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/lifecycle/repair.mjs")).href
);
const { evaluateGate, verifyStoredGate } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/lifecycle/gate.mjs")).href
);
const { generateReviewerKeyPair, signReviewReport } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/review/validate.mjs")).href
);
const { arbitrateReviews } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/review/arbitrate.mjs")).href
);
const { runCalibrationCheck, CALIBRATION_FIXTURES } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/review/calibration.mjs")).href
);
const { evaluateHook } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/hook.mjs")).href
);
const { getRubric } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/core/config.mjs")).href
);

function runCli(args) {
  return spawnSync("node", [CLI, ...args], { encoding: "utf8" });
}

function buildReviewFromRubric(runId, seal, screenshotsInspected, overrides = {}) {
  const rubric = getRubric();
  const dimensions = {};
  let totalScore = 0;
  for (const d of rubric.dimensions) {
    const score = overrides.lowScore ? Math.max(1, d.max - 3) : d.max;
    totalScore += score;
    dimensions[d.id] = {
      score,
      max: d.max,
      rationale: score < d.max ? "Observed visual/structural defect cited in evidence." : "Verified rendered evidence cleanly.",
      evidenceRefs: [screenshotsInspected[0]],
    };
  }
  return {
    schemaVersion: "5.0.0",
    runId,
    seal,
    builderId: "builder-v5",
    reviewerId: "critic-ext-01",
    reviewerContext: "isolated-external-session",
    independenceLevel: overrides.independenceLevel || "INDEPENDENT_EXTERNAL",
    blindedCandidateId: overrides.blindedCandidateId || "cand-001",
    screenshotsInspected,
    dimensions,
    totalScore,
    issues: [],
    confidence: 0.92,
    limitations: overrides.limitations || [],
    approved: !overrides.lowScore,
    signature: null,
  };
}

describe("M09 Lifecycle Gate, Cryptographic Seals, Review Calibration & Hooks", () => {
  it("enforces legal lifecycle transitions, workspace locks, and repair round caps", async () => {
    assertValidTransition("NEW", "PLANNED");
    assert.throws(() => assertValidTransition("NEW", "ACCEPTED"), /Illegal lifecycle transition/);

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-m09-lock-"));
    try {
      await withWorkspaceLock(dir, async () => {
        await assert.rejects(
          () => withWorkspaceLock(dir, async () => {}, { timeoutMs: 80 }),
          /Concurrent workspace lock held/,
        );
      });

      const rDir = path.join(dir, ".formforge/runs/r1");
      fs.mkdirSync(rDir, { recursive: true });
      fs.writeFileSync(path.join(dir, ".formforge/state.json"), JSON.stringify({ schemaVersion: "5.0.0", activeRunId: "r1", state: "REJECTED" }));
      fs.writeFileSync(path.join(rDir, "gate.json"), JSON.stringify({ state: "REJECTED", round: 0, reasons: [] }));

      assert.equal(beginRepairRound(dir, "r1", "fix 1").round, 1);
      fs.writeFileSync(path.join(dir, ".formforge/state.json"), JSON.stringify({ schemaVersion: "5.0.0", activeRunId: "r1", state: "REJECTED" }));
      assert.equal(beginRepairRound(dir, "r1", "fix 2").round, 2);
      fs.writeFileSync(path.join(dir, ".formforge/state.json"), JSON.stringify({ schemaVersion: "5.0.0", activeRunId: "r1", state: "REJECTED" }));
      assert.equal(beginRepairRound(dir, "r1", "fix 3").round, 3);
      assert.equal(beginRepairRound(dir, "r1", "fix 4").exhausted, true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("validates rubric calibration and arbiter non-waivability", () => {
    const cal = runCalibrationCheck((fx) => ({
      totalScore: fx.expectedApproved ? 94 : fx.id.includes("slop") ? 42 : 54,
      approved: fx.expectedApproved,
      detectedDefects: fx.knownDefects,
    }));
    assert.equal(cal.allPassed, true);
    assert.equal(CALIBRATION_FIXTURES.length, 3);

    const arb = arbitrateReviews(
      [{ independenceLevel: "INDEPENDENT_EXTERNAL", totalScore: 95, approved: true, dimensions: { originality: { score: 15 } } }],
      { mandatoryFailures: 1, results: [{ status: "FAIL" }] },
    );
    assert.equal(arb.decision, "REJECTED");
    assert.equal(arb.waivedAnyFailure, false);
  });

  it("enforces review signing, SELF_REVIEW blocking, gate acceptance, hook invalidation after edits", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-m09-gate-"));
    try {
      const briefPath = path.join(dir, "brief.json");
      fs.writeFileSync(
        briefPath,
        JSON.stringify({
          id: "lumina-arch",
          rawBrief: "Build an architectural concrete pavilion showcase for structural engineers to open engineering specifications.",
          primaryUserTask: "Open engineering specifications",
          stack: "vanilla",
        }),
      );

      assert.equal(runCli(["init", "--project", dir, "--brief", briefPath, "--run", "g1", "--json"]).status, 0);
      assert.equal(runCli(["plan", "--project", dir, "--run", "g1", "--json"]).status, 0);
      assert.equal(runCli(["select", "--project", dir, "--run", "g1", "--json"]).status, 0);
      assert.equal(runCli(["compile", "--project", dir, "--run", "g1", "--json"]).status, 0);
      assert.equal(runCli(["audit", "--project", dir, "--run", "g1", "--all", "--json"]).status, 3);

      // 1. Gate without review is BLOCKED (exit 3)
      const gBlocked = runCli(["gate", "--project", dir, "--run", "g1", "--json"]);
      assert.equal(gBlocked.status, 3);
      assert.equal(JSON.parse(gBlocked.stdout).decision, "BLOCKED");

      // 2. Gate with --allow-limitations succeeds as ACCEPTED_WITH_LIMITATIONS
      const gPartial = runCli(["gate", "--project", dir, "--run", "g1", "--allow-limitations", "--json"]);
      assert.equal(gPartial.status, 0);
      assert.equal(JSON.parse(gPartial.stdout).decision, "ACCEPTED_WITH_LIMITATIONS");

      // 3. Request blinded review packet
      const reqRes = runCli(["review", "request", "--project", dir, "--run", "g1", "--json"]);
      assert.equal(reqRes.status, 0);
      const reqJson = JSON.parse(reqRes.stdout);
      assert.equal(reqJson.packet.status, "READY_FOR_AGENT");
      const shotPaths = reqJson.packet.screenshots.map((s) => s.path);
      assert.ok(shotPaths.length >= 5);

      // 4. Reject SELF_REVIEW & stale seals cleanly
      const selfPath = path.join(dir, "self-review.json");
      fs.writeFileSync(selfPath, JSON.stringify(buildReviewFromRubric("g1", reqJson.packet.seal, shotPaths, { independenceLevel: "SELF_REVIEW" })));
      assert.equal(runCli(["review", "ingest", "--project", dir, "--run", "g1", "--report", selfPath, "--json"]).status, 1);

      const stalePath = path.join(dir, "stale-review.json");
      fs.writeFileSync(stalePath, JSON.stringify(buildReviewFromRubric("g1", "wrong-seal", shotPaths)));
      assert.equal(runCli(["review", "ingest", "--project", dir, "--run", "g1", "--report", stalePath, "--json"]).status, 1);

      // 5. Same-model review ingestion results in honest ACCEPTED_WITH_LIMITATIONS
      const isoPath = path.join(dir, "iso-review.json");
      fs.writeFileSync(
        isoPath,
        JSON.stringify(
          buildReviewFromRubric("g1", reqJson.packet.seal, shotPaths, {
            independenceLevel: "CONTEXT_ISOLATED_SAME_MODEL",
            blindedCandidateId: reqJson.packet.blindedCandidateId,
          }),
        ),
      );
      assert.equal(runCli(["review", "ingest", "--project", dir, "--run", "g1", "--report", isoPath, "--json"]).status, 0);
      assert.equal(runCli(["audit", "--project", dir, "--run", "g1", "--all", "--json"]).status, 0);
      const gSameModel = JSON.parse(runCli(["gate", "--project", dir, "--run", "g1", "--json"]).stdout);
      assert.equal(gSameModel.decision, "ACCEPTED_WITH_LIMITATIONS");

      // 6. Ed25519 signed INDEPENDENT_EXTERNAL review leads to full ACCEPTED + clean hook pass
      const keys = generateReviewerKeyPair();
      const pubPath = path.join(dir, "critic.pub.pem");
      fs.writeFileSync(pubPath, keys.publicKey);
      const extReport = signReviewReport(
        buildReviewFromRubric("g1", reqJson.packet.seal, shotPaths, {
          independenceLevel: "INDEPENDENT_EXTERNAL",
          blindedCandidateId: reqJson.packet.blindedCandidateId,
        }),
        keys.privateKey,
      );
      const extPath = path.join(dir, "ext-review.json");
      fs.writeFileSync(extPath, JSON.stringify(extReport));
      assert.equal(
        runCli(["review", "ingest", "--project", dir, "--run", "g1", "--report", extPath, "--public-key", pubPath, "--json"]).status,
        0,
      );
      assert.equal(runCli(["audit", "--project", dir, "--run", "g1", "--all", "--json"]).status, 0);
      const gAcceptedRes = runCli(["gate", "--project", dir, "--run", "g1", "--json"]);
      assert.equal(gAcceptedRes.status, 0, gAcceptedRes.stdout);
      const gAccepted = JSON.parse(gAcceptedRes.stdout);
      assert.equal(gAccepted.decision, "ACCEPTED");
      assert.ok(gAccepted.seal);

      // Hooks pass while clean
      assert.equal(evaluateHook(dir, { FORMFORGE_PROVIDER: "claude" }).output, null);
      assert.equal(evaluateHook(dir, { FORMFORGE_PROVIDER: "codex" }).output, null);
      assert.equal(evaluateHook(dir, { FORMFORGE_PROVIDER: "generic" }).exitCode, 0);

      // 7. Post-acceptance file modification immediately invalidates seal & blocks hooks
      fs.appendFileSync(path.join(dir, "dist/index.html"), "\n<!-- post-acceptance unverified edit -->\n");
      const staleVerify = verifyStoredGate(dir, "g1");
      assert.equal(staleVerify.valid, false);
      assert.equal(staleVerify.decision, "BLOCKED");
      assert.ok(staleVerify.staleFields.includes("source"));
      assert.ok(staleVerify.staleFields.includes("build"));

      const claudeBlocked = evaluateHook(dir, { FORMFORGE_PROVIDER: "claude" });
      assert.equal(claudeBlocked.output.decision, "block");
      const manualBlocked = evaluateHook(dir, { FORMFORGE_PROVIDER: "generic" });
      assert.equal(manualBlocked.exitCode, 3);

      // Re-evaluating gate fails/rejects stale build digest cleanly
      const reGate = await evaluateGate({ projectRoot: dir, runId: "g1" });
      assert.equal(reGate.decision, "REJECTED");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
