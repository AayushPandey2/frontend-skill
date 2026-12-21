import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

import { acquireLocks, releaseLocks, inspectLockStatus, LOCK_STATUSES } from "../../skills/formforge/scripts/lib/handoff/locks.mjs";
import { exportPatchProposal, PATCHABILITY_CLASSES } from "../../skills/formforge/scripts/lib/handoff/protect.mjs";
import {
  applyPatchTransaction,
  inspectIncompleteTransactions,
  recoverInterruptedTransaction,
} from "../../skills/formforge/scripts/lib/handoff/recovery.mjs";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TEST_DIR, "../..");
const FF_BIN = path.join(REPO_ROOT, "skills/formforge/scripts/ff.mjs");

function sha256(p) {
  return createHash("sha256").update(fs.readFileSync(p)).digest("hex");
}

function runFfAsync(args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [FF_BIN, ...args], { cwd, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => { stdout += d; });
    child.stderr.on("data", (d) => { stderr += d; });
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

describe("Alpha.6 transaction safety: stale conflict, cross-process locks, protected files, multi-file rollback, rollback conflict & crash recovery", () => {
  it("rejects stale source hash via STALE_SOURCE_CONFLICT (exit 1) after acquiring ownership and leaves file intact", async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-a6-stale-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const cssPath = path.join(dir, "styles.css");
    fs.writeFileSync(cssPath, "#hero { gap: 1rem; }\n");

    const proposal = exportPatchProposal({
      projectDir: dir,
      variantId: "v1",
      experiment: {
        schemaVersion: "1.0.0",
        experimentId: "exp-stale",
        route: "/",
        objective: "Increase gap",
        variants: [{ id: "v1", changes: [{ kind: "css", selector: "#hero", property: "gap", value: "2rem" }] }],
      },
      writeArtifact: true,
    });
    assert.equal(proposal.patchability, PATCHABILITY_CLASSES.DIRECT_CSS);

    // Concurrent external modification occurs after export
    const modifiedText = "#hero { gap: 1.5rem; }\n";
    fs.writeFileSync(cssPath, modifiedText);

    const res = await runFfAsync(["handoff", "apply-patch", proposal.artifactPath, "--project", dir], REPO_ROOT);
    assert.equal(res.status, 1);
    const env = JSON.parse(res.stdout.trim());
    assert.equal(env.data.status, "STALE_SOURCE_CONFLICT");
    assert.equal(fs.readFileSync(cssPath, "utf8"), modifiedText);
  });

  it("enforces cross-process O_EXCL lock contention and refuses deleting active child locks", async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-a6-lockproc-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const cssPath = path.join(dir, "styles.css");
    fs.writeFileSync(cssPath, "#card { padding: 12px; }\n");

    const proposal = exportPatchProposal({
      projectDir: dir,
      variantId: "v1",
      experiment: {
        schemaVersion: "1.0.0",
        experimentId: "exp-lock",
        route: "/",
        objective: "Adjust padding",
        variants: [{ id: "v1", changes: [{ kind: "css", selector: "#card", property: "padding", value: "20px" }] }],
      },
      writeArtifact: true,
    });

    const lockModUrl = new URL("../../skills/formforge/scripts/lib/handoff/locks.mjs", import.meta.url).href;
    const holderScript = `
      import { acquireLocks, releaseLocks } from ${JSON.stringify(lockModUrl)};
      const lock = acquireLocks({ projectDir: ${JSON.stringify(dir)}, targets: ["styles.css"], transactionId: "tx-holder", ownerId: "other-agent" });
      process.stdout.write("LOCKED:" + lock.locks[0].lockPath + "\\n");
      setTimeout(() => { releaseLocks(lock); process.exit(0); }, 2500);
    `;
    const child = spawn(process.execPath, ["--input-type=module", "-e", holderScript], { stdio: ["ignore", "pipe", "pipe"] });
    const lockPath = await new Promise((resolve, reject) => {
      let buf = "";
      child.stdout.on("data", (d) => {
        buf += d.toString();
        const m = buf.match(/LOCKED:([^\n]+)/);
        if (m) resolve(m[1].trim());
      });
      child.on("error", reject);
    });

    assert.equal(inspectLockStatus(lockPath), LOCK_STATUSES.ACTIVE);

    // Competing transaction must fail with LOCK_CONTENTION (exit 3) and leave child's lock file intact
    const blockedRes = await runFfAsync(["handoff", "apply-patch", proposal.artifactPath, "--project", dir], REPO_ROOT);
    assert.equal(blockedRes.status, 3);
    const blockedEnv = JSON.parse(blockedRes.stdout.trim());
    assert.equal(blockedEnv.data.status, "BLOCKED");
    assert.equal(blockedEnv.data.code, "LOCK_CONTENTION");
    assert.equal(fs.existsSync(lockPath), true, "Must not delete active cross-process lock");

    await new Promise((r) => child.on("close", r));
  });

  it("rolls back multi-file changes on live Chromium regression (0px mobile overflow breach) and verifies restored hashes", async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-a6-rb-"));
    const aCss = path.join(dir, "a.css");
    const bCss = path.join(dir, "b.css");
    const unrelatedTxt = path.join(dir, "notes.txt");
    const indexHtml = path.join(dir, "index.html");

    fs.writeFileSync(aCss, ":root { --card-pad: 12px; }\n");
    fs.writeFileSync(bCss, ".banner { width: 100%; background: #ffffff; color: #111827; }\n");
    fs.writeFileSync(unrelatedTxt, "keep-me-unchanged\n");
    fs.writeFileSync(
      indexHtml,
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/a.css"><link rel="stylesheet" href="/b.css"></head><body style="margin:0;padding:var(--card-pad);"><main><div class="banner"><h1>Regression Rollback Fixture</h1></div></main></body></html>`,
    );

    const hashABefore = sha256(aCss);
    const hashBBefore = sha256(bCss);
    const hashUnrelated = sha256(unrelatedTxt);

    const server = http.createServer((req, res) => {
      const p = new URL(req.url, "http://127.0.0.1").pathname;
      const file = p === "/" ? indexHtml : path.join(dir, p.replace(/^\/+/, ""));
      if (!fs.existsSync(file)) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.writeHead(200, { "content-type": file.endsWith(".css") ? "text/css" : "text/html" });
      res.end(fs.readFileSync(file));
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const url = `http://127.0.0.1:${server.address().port}`;

    t.after(async () => {
      await new Promise((r) => server.close(r));
      fs.rmSync(dir, { recursive: true, force: true });
    });

    // Multi-file proposal where b.css introduces 520px mobile horizontal overflow regression
    const proposal = {
      schemaVersion: "1.0.0",
      patchId: "multifile-reg-001",
      experimentId: "exp-reg",
      variantId: "v-bad",
      projectDir: dir,
      patchability: PATCHABILITY_CLASSES.DIRECT_CSS,
      creativeObjective: "Adjust padding and banner width (triggers 320px overflow regression)",
      targets: [
        {
          path: "a.css",
          baseRevisionSha256: hashABefore,
          edits: [{ expectedOriginal: "--card-pad: 12px;", replacement: "--card-pad: 20px;", selectorContext: ":root" }],
        },
        {
          path: "b.css",
          baseRevisionSha256: hashBBefore,
          edits: [{ expectedOriginal: "width: 100%;", replacement: "width: 520px;", selectorContext: ".banner" }],
        },
      ],
    };
    const propPath = path.join(dir, "proposal-reg.json");
    fs.writeFileSync(propPath, JSON.stringify(proposal, null, 2));

    const res = await runFfAsync(["handoff", "apply-patch", propPath, "--url", url, "--project", dir], REPO_ROOT);
    assert.equal(res.status, 1, res.stdout);
    const env = JSON.parse(res.stdout.trim());
    const data = env.offloaded ? JSON.parse(fs.readFileSync(env.artifactPath, "utf8")) : env.data;

    assert.equal(data.status, "ROLLED_BACK");
    assert.equal(data.state, "ROLLED_BACK");
    assert.equal(data.code, "REGRESSION_HALT");
    assert.equal(data.regressionHalt, true);
    assert.equal(data.rollbackConflict, false);
    assert.equal(data.recoveryRequired, false);
    assert.equal(data.rollbackVerifiedShaMatch, true);
    assert.equal(data.restoredTargets?.length, 2);
    assert.ok((data.verification?.responsive?.issueCount ?? 0) > 0);

    assert.equal(sha256(aCss), hashABefore, "a.css must be restored cleanly");
    assert.equal(sha256(bCss), hashBBefore, "b.css must be restored cleanly");
    assert.equal(sha256(unrelatedTxt), hashUnrelated, "unrelated file untouched");
  });

  it("handles rollback conflicts without overwriting concurrent user edits and recovers interrupted transactions across stages", async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-a6-crash-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const aCss = path.join(dir, "a.css");
    const bCss = path.join(dir, "b.css");
    fs.writeFileSync(aCss, "#a { margin: 4px; }\n");
    fs.writeFileSync(bCss, "#b { margin: 4px; }\n");

    // 1. Rollback conflict preserves unexpected external user edit during ROLLING_BACK
    const conflictProposal = {
      schemaVersion: "1.0.0",
      patchId: "rb-conflict-001",
      experimentId: "exp-conflict",
      variantId: "v1",
      projectDir: dir,
      patchability: PATCHABILITY_CLASSES.DIRECT_CSS,
      creativeObjective: "Trigger rollback conflict safely",
      targets: [
        {
          path: "a.css",
          baseRevisionSha256: sha256(aCss),
          edits: [{ expectedOriginal: "margin: 4px;", replacement: "margin: 8px;", selectorContext: "#a" }],
        },
        {
          path: "b.css",
          baseRevisionSha256: sha256(bCss),
          edits: [{ expectedOriginal: "margin: 4px;", replacement: "margin: 8px;", selectorContext: "#b" }],
        },
      ],
    };

    const userConcurrentContent = "#b { margin: 99px; /* user manual edit */ }\n";
    const conflictTx = await applyPatchTransaction({
      proposal: conflictProposal,
      projectDir: dir,
      verifyFn: async () => {
        // Simulate external concurrent edit to b.css before rollback begins
        fs.writeFileSync(bCss, userConcurrentContent);
        return { ok: false, reason: "Deliberate regression" };
      },
    });
    assert.equal(conflictTx.ok, false);
    assert.equal(conflictTx.recoveryRequired, true);
    assert.equal(conflictTx.rollbackVerifiedShaMatch, false);
    assert.equal(fs.readFileSync(bCss, "utf8"), userConcurrentContent, "Concurrent external edit MUST NOT be overwritten during rollback");

    // 2. Simulated crashes across PREPARED, APPLYING, APPLIED, VERIFYING + safe recovery
    for (const stage of ["PREPARED", "APPLYING", "APPLIED", "VERIFYING"]) {
      const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), `ff-a6-stage-${stage}-`));
      t.after(() => fs.rmSync(stageDir, { recursive: true, force: true }));
      const f1 = path.join(stageDir, "t1.css");
      const f2 = path.join(stageDir, "t2.css");
      fs.writeFileSync(f1, "#t1 { gap: 4px; }\n");
      fs.writeFileSync(f2, "#t2 { gap: 4px; }\n");
      const orig1 = sha256(f1);
      const orig2 = sha256(f2);

      const prop = {
        schemaVersion: "1.0.0",
        patchId: `crash-${stage}`,
        experimentId: "exp-crash",
        variantId: "v1",
        projectDir: stageDir,
        patchability: PATCHABILITY_CLASSES.DIRECT_CSS,
        creativeObjective: `Simulate crash at ${stage}`,
        targets: [
          { path: "t1.css", baseRevisionSha256: orig1, edits: [{ expectedOriginal: "gap: 4px;", replacement: "gap: 12px;", selectorContext: "#t1" }] },
          { path: "t2.css", baseRevisionSha256: orig2, edits: [{ expectedOriginal: "gap: 4px;", replacement: "gap: 12px;", selectorContext: "#t2" }] },
        ],
      };

      const crashRes = await applyPatchTransaction({
        proposal: prop,
        projectDir: stageDir,
        simulatedCrashStage: stage,
      });
      assert.equal(crashRes.status, "SIMULATED_CRASH");

      const incomplete = inspectIncompleteTransactions(stageDir);
      assert.equal(incomplete.length, 1);

      const rec = recoverInterruptedTransaction({ projectDir: stageDir, transactionId: crashRes.transactionId });
      assert.equal(rec.ok, true);
      assert.equal(rec.status, "ROLLED_BACK");
      assert.equal(rec.code, "RECOVERED_TO_ORIGINAL");
      assert.equal(rec.rollbackVerifiedShaMatch, true);
      assert.equal(sha256(f1), orig1);
      assert.equal(sha256(f2), orig2);
    }
  });
});
