import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

import { generateReviewerKeyPair } from "../../skills/formforge/scripts/lib/review/validate.mjs";
import { EXIT_CODES } from "../../skills/formforge/scripts/lib/core/errors.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");
const CLI = path.join(REPO_ROOT, "skills/formforge/scripts/formforge.mjs");

function runCli(args) {
  return spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8" });
}

describe("M15 Blind Evaluation Export, Ed25519 Signing & Import", () => {
  it("exports anonymized A/B packet, rejects disclosed briefs under --strict-unseen, enforces Ed25519 + independence, and imports unblinded results", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ff-eval-pack-"));
    try {
      const briefsDir = path.join(tmp, "unseen-briefs");
      fs.mkdirSync(briefsDir, { recursive: true });
      fs.writeFileSync(
        path.join(briefsDir, "U01.md"),
        "# Coastal Tide Observatory\n\nInspect real-time tidal harmonic gauges and open station logs.\n",
      );
      fs.writeFileSync(
        path.join(briefsDir, "U02.md"),
        "# Nordic Ceramics Studio\n\nExplore stoneware vessel collections and reserve studio viewing slots.\n",
      );

      // 1. --strict-unseen rejects disclosed briefs from cohort-manifest.json
      const strictFail = runCli([
        "eval-pack", "export",
        "--briefs", path.join(REPO_ROOT, "benchmarks/briefs/disclosed"),
        "--disclosed-manifest", path.join(REPO_ROOT, "benchmarks/briefs/cohort-manifest.json"),
        "--strict-unseen",
        "--out", path.join(tmp, "should-fail"),
        "--json",
      ]);
      assert.equal(strictFail.status, EXIT_CODES.RULE_FAILURE);

      // 2. Export blind packet for unseen briefs
      const packOut = path.join(tmp, "pack");
      const expRes = runCli([
        "eval-pack", "export",
        "--briefs", briefsDir,
        "--disclosed-manifest", path.join(REPO_ROOT, "benchmarks/briefs/cohort-manifest.json"),
        "--strict-unseen",
        "--seed", "fixed-test-seed-1",
        "--viewports", "390,1440",
        "--out", packOut,
        "--json",
      ]);
      assert.equal(expRes.status, 0, expRes.stderr || expRes.stdout);
      const expJson = JSON.parse(expRes.stdout);
      assert.equal(expJson.pairCount, 2);
      assert.ok(fs.existsSync(expJson.packetJsonPath));
      assert.ok(fs.existsSync(expJson.viewerHtmlPath));
      assert.ok(fs.existsSync(expJson.unblindingKeyPath));

      const packet = JSON.parse(fs.readFileSync(expJson.packetJsonPath, "utf8"));
      for (const pair of packet.pairs) {
        assert.equal(pair.pairId.toLowerCase().includes("formforge"), false);
        assert.equal(pair.screenshotsA.length, 2);
        assert.equal(pair.screenshotsB.length, 2);
        for (const s of [...pair.screenshotsA, ...pair.screenshotsB]) {
          assert.equal(fs.existsSync(path.join(expJson.packetDir, s.path)), true);
        }
      }

      // 3. Generate Ed25519 keypair and test fail-closed guards
      const keys = generateReviewerKeyPair();
      const privPath = path.join(tmp, "reviewer.priv.pem");
      const pubPath = path.join(tmp, "reviewer.pub.pem");
      fs.writeFileSync(privPath, keys.privateKey);
      fs.writeFileSync(pubPath, keys.publicKey);

      // Unsigned scores must fail closed
      const unsignedPath = expJson.scoresTemplatePath;
      const unsignedImp = runCli([
        "eval-pack", "import",
        "--key", expJson.unblindingKeyPath,
        "--scores", unsignedPath,
        "--public-key", pubPath,
        "--json",
      ]);
      assert.equal(unsignedImp.status, EXIT_CODES.RULE_FAILURE);

      // SELF_REVIEW even when signed must fail closed
      const selfScoresPath = path.join(tmp, "self-scores.json");
      const tpl = JSON.parse(fs.readFileSync(unsignedPath, "utf8"));
      fs.writeFileSync(selfScoresPath, JSON.stringify({ ...tpl, independenceLevel: "SELF_REVIEW" }, null, 2));
      assert.equal(runCli(["eval-pack", "sign", "--scores", selfScoresPath, "--private-key", privPath, "--json"]).status, 0);
      assert.equal(
        runCli([
          "eval-pack", "import",
          "--key", expJson.unblindingKeyPath,
          "--scores", selfScoresPath,
          "--public-key", pubPath,
          "--json",
        ]).status,
        EXIT_CODES.RULE_FAILURE,
      );

      // 4. Sign valid INDEPENDENT_EXTERNAL judgments picking Formforge's slot on both pairs
      const unblindKey = JSON.parse(fs.readFileSync(expJson.unblindingKeyPath, "utf8"));
      const validScoresPath = path.join(tmp, "ext-scores-1.json");
      const validScores = {
        ...tpl,
        reviewerId: "ext-human-01",
        independenceLevel: "INDEPENDENT_EXTERNAL",
        judgments: packet.pairs.map((p) => {
          const mapping = unblindKey.pairs[p.pairId];
          const ffSlot = mapping.A === "formforge" ? "A" : "B";
          return {
            pairId: p.pairId,
            winner: ffSlot,
            confidence: 0.9,
            rationale: "Stronger typography hierarchy and domain-grounded visual tokens.",
          };
        }),
      };
      fs.writeFileSync(validScoresPath, JSON.stringify(validScores, null, 2));
      assert.equal(runCli(["eval-pack", "sign", "--scores", validScoresPath, "--private-key", privPath, "--json"]).status, 0);

      // Temp copy of benchmark summary to verify update
      const tempSummaryPath = path.join(tmp, "summary.json");
      fs.copyFileSync(path.join(REPO_ROOT, "benchmarks/baselines/v5-benchmark-summary.json"), tempSummaryPath);

      const impRes = runCli([
        "eval-pack", "import",
        "--key", expJson.unblindingKeyPath,
        "--scores", validScoresPath,
        "--public-key", pubPath,
        "--summary", tempSummaryPath,
        "--json",
      ]);
      assert.equal(impRes.status, 0, impRes.stderr || impRes.stdout);
      const impJson = JSON.parse(impRes.stdout);
      assert.equal(impJson.verifiedEd25519, true);
      assert.equal(impJson.wins, 2);
      assert.equal(impJson.losses, 0);
      assert.equal(impJson.winRate, 1);
      assert.equal(impJson.unseenBriefCount, 2);
      assert.equal(impJson.meetsAcceptanceProtocol, false); // Requires >= 12 unseen briefs, >= 2 reviewers, >= 24 judgments

      const updatedSummary = JSON.parse(fs.readFileSync(tempSummaryPath, "utf8"));
      assert.equal(updatedSummary.comparators.blindHumanEvaluation.winRate, 1);
      assert.equal(updatedSummary.comparators.tasteSkillPinned.blindHumanPreferenceRate, 1);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
