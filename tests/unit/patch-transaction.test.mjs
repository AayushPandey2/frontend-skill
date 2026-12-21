import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

import {
  PATCHABILITY_CLASSES,
  exportPatchProposal,
} from "../../skills/formforge/scripts/lib/handoff/protect.mjs";
import {
  acquireLocks,
  releaseLocks,
} from "../../skills/formforge/scripts/lib/handoff/locks.mjs";
import {
  FUTURE_ALPHA7_SUBCOMMANDS,
  TRANSACTION_STATES,
  applyPatchTransaction,
  inspectIncompleteTransactions,
  recoverInterruptedTransaction,
  runHandoffCommand,
} from "../../skills/formforge/scripts/lib/handoff/recovery.mjs";
import { hashFileSha256 } from "../../skills/formforge/scripts/lib/core/io.mjs";
import { validateEnvelope } from "../../skills/formforge/scripts/lib/core/schema.mjs";

function makeTempProject(t, prefix = "ff-tx-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, "src"), { recursive: true });
  fs.writeFileSync(
    path.join(dir, "src", "tokens.css"),
    ":root {\n  --brand-accent: #2563eb;\n}\n",
  );
  fs.writeFileSync(
    path.join(dir, "src", "hero.css"),
    ".hero-title {\n  letter-spacing: 0em;\n}\n",
  );
  return dir;
}

function makeMultiFileProposal(projectDir) {
  return exportPatchProposal({
    projectDir,
    experiment: {
      experimentId: "exp-multi",
      variants: [
        {
          id: "v-multi",
          css: ":root { --brand-accent: #0f766e; }\n.hero-title { letter-spacing: -0.02em; }",
        },
      ],
    },
    variantId: "v-multi",
  });
}

test("applyPatchTransaction commits multi-file patch cleanly, writes checkpoint, and releases locks", async (t) => {
  const projectDir = makeTempProject(t);
  const proposal = makeMultiFileProposal(projectDir);
  assert.equal(proposal.targets.length, 2);

  let verifiedSawNewBytes = false;
  const res = await applyPatchTransaction({
    projectDir,
    proposal,
    transactionId: "tx-happy-01",
    verifyFn: async ({ targets }) => {
      verifiedSawNewBytes = targets.every(
        (tgt) => hashFileSha256(path.join(projectDir, tgt.path)) === tgt.expectedOutputSha256,
      );
      return { ok: true };
    },
  });

  assert.equal(res.ok, true);
  assert.equal(res.exitCode, 0);
  assert.equal(res.status, "COMMITTED");
  assert.equal(verifiedSawNewBytes, true);
  assert.match(fs.readFileSync(path.join(projectDir, "src/tokens.css"), "utf8"), /#0f766e/);
  assert.match(fs.readFileSync(path.join(projectDir, "src/hero.css"), "utf8"), /-0\.02em/);

  const locksDir = path.join(projectDir, ".formforge", "locks");
  const remainingLocks = fs.existsSync(locksDir) ? fs.readdirSync(locksDir) : [];
  assert.deepEqual(remainingLocks, []);
  assert.deepEqual(inspectIncompleteTransactions(projectDir), []);
  assert.ok(TRANSACTION_STATES.includes("COMMITTED"));
});

test("applyPatchTransaction rejects non-eligible and mixed patchability classes without touching source", async (t) => {
  const projectDir = makeTempProject(t);
  const origTokens = fs.readFileSync(path.join(projectDir, "src/tokens.css"), "utf8");

  for (const cls of [
    PATCHABILITY_CLASSES.FRAMEWORK_SOURCE,
    PATCHABILITY_CLASSES.BUILDER_HANDOFF_REQUIRED,
    PATCHABILITY_CLASSES.UNSAFE_TO_PERSIST,
  ]) {
    const proposal = exportPatchProposal({
      projectDir,
      experiment: {
        experimentId: `exp-${cls}`,
        variants: [{ id: "v1", kind: "image-candidate", html: "<img src='x.webp' />" }],
      },
      variantId: "v1",
    });
    proposal.patchability = cls;

    const res = await applyPatchTransaction({ projectDir, proposal });
    assert.equal(res.ok, false);
    assert.equal(res.exitCode, 1);
    assert.equal(res.status, cls);
    assert.equal(res.mutated, false);
    assert.ok(res.builderHandoff?.required);
  }

  // Mixed target inside an otherwise DIRECT_CSS proposal
  const mixed = makeMultiFileProposal(projectDir);
  mixed.targets[1].patchability = PATCHABILITY_CLASSES.FRAMEWORK_SOURCE;
  const mixedRes = await applyPatchTransaction({ projectDir, proposal: mixed });
  assert.equal(mixedRes.ok, false);
  assert.equal(mixedRes.exitCode, 1);
  assert.equal(mixedRes.status, PATCHABILITY_CLASSES.FRAMEWORK_SOURCE);
  assert.equal(mixedRes.mutated, false);

  assert.equal(fs.readFileSync(path.join(projectDir, "src/tokens.css"), "utf8"), origTokens);
});

test("applyPatchTransaction enforces lock-before-hash-check order and rejects STALE_SOURCE_CONFLICT cleanly", async (t) => {
  const projectDir = makeTempProject(t);
  const proposal = makeMultiFileProposal(projectDir);

  // Mutate file externally so proposal baseRevisionSha256 becomes stale
  fs.writeFileSync(
    path.join(projectDir, "src", "tokens.css"),
    ":root {\n  --brand-accent: #dc2626;\n}\n",
  );

  // 1. Hold lock first: lock contention (exit 3) MUST trigger BEFORE stale hash check (exit 1)!
  const heldLock = acquireLocks({
    projectDir,
    targets: ["src/tokens.css"],
    transactionId: "tx-other",
    ownerId: "other-owner",
  });
  const lockFirstRes = await applyPatchTransaction({ projectDir, proposal });
  assert.equal(lockFirstRes.ok, false);
  assert.equal(lockFirstRes.exitCode, 3);
  assert.equal(lockFirstRes.code, "LOCK_CONTENTION");
  releaseLocks(heldLock);

  // 2. Without lock contention, acquires lock -> detects STALE_SOURCE_CONFLICT -> releases locks -> exit 1
  const staleRes = await applyPatchTransaction({ projectDir, proposal });
  assert.equal(staleRes.ok, false);
  assert.equal(staleRes.exitCode, 1);
  assert.equal(staleRes.code, "STALE_SOURCE_CONFLICT");
  assert.equal(staleRes.mutated, false);
  assert.equal(staleRes.staleTargets.length, 1);
  assert.equal(staleRes.staleTargets[0].path, "src/tokens.css");
  assert.deepEqual(fs.readdirSync(path.join(projectDir, ".formforge", "locks")), []);
});

test("applyPatchTransaction rolls back all targets on verification failure and verifies SHA-256 match", async (t) => {
  const projectDir = makeTempProject(t);
  const proposal = makeMultiFileProposal(projectDir);
  const origTokensSha = hashFileSha256(path.join(projectDir, "src/tokens.css"));
  const origHeroSha = hashFileSha256(path.join(projectDir, "src/hero.css"));

  const res = await applyPatchTransaction({
    projectDir,
    proposal,
    transactionId: "tx-rollback-01",
    verifyFn: async () => ({ ok: false, reason: "Horizontal overflow at 320px" }),
  });

  assert.equal(res.ok, false);
  assert.equal(res.exitCode, 1);
  assert.equal(res.status, "ROLLED_BACK");
  assert.equal(res.code, "REGRESSION_HALT");
  assert.equal(res.regressionHalt, true);
  assert.equal(res.rollbackVerifiedShaMatch, true);
  assert.equal(res.rollbackConflict, false);
  assert.equal(res.recoveryRequired, false);

  assert.equal(hashFileSha256(path.join(projectDir, "src/tokens.css")), origTokensSha);
  assert.equal(hashFileSha256(path.join(projectDir, "src/hero.css")), origHeroSha);
  assert.deepEqual(fs.readdirSync(path.join(projectDir, ".formforge", "locks")), []);
  assert.deepEqual(inspectIncompleteTransactions(projectDir), []);
});

test("applyPatchTransaction preserves concurrent external edits during rollback and enters RECOVERY_REQUIRED", async (t) => {
  const projectDir = makeTempProject(t);
  const proposal = makeMultiFileProposal(projectDir);
  const origHeroSha = hashFileSha256(path.join(projectDir, "src/hero.css"));
  const userEditText = ":root {\n  --brand-accent: #9333ea; /* concurrent user edit */\n}\n";

  const res = await applyPatchTransaction({
    projectDir,
    proposal,
    transactionId: "tx-conflict-01",
    verifyFn: async () => {
      // Simulate concurrent external edit to tokens.css while verification runs
      fs.writeFileSync(path.join(projectDir, "src/tokens.css"), userEditText);
      return { ok: false, reason: "Contrast regression" };
    },
  });

  assert.equal(res.ok, false);
  assert.equal(res.exitCode, 1);
  assert.equal(res.status, "RECOVERY_REQUIRED");
  assert.equal(res.code, "ROLLBACK_CONFLICT");
  assert.equal(res.rollbackConflict, true);
  assert.equal(res.recoveryRequired, true);
  assert.equal(res.rollbackVerifiedShaMatch, false);
  assert.equal(res.conflictedTargets.length, 1);
  assert.equal(res.conflictedTargets[0].path, "src/tokens.css");

  // Conflicted user edit MUST NOT be overwritten; unconflicted hero.css IS restored cleanly!
  assert.equal(fs.readFileSync(path.join(projectDir, "src/tokens.css"), "utf8"), userEditText);
  assert.equal(hashFileSha256(path.join(projectDir, "src/hero.css")), origHeroSha);

  // Incomplete RECOVERY_REQUIRED transaction blocks future transactions on tokens.css
  const blockedRes = await applyPatchTransaction({ projectDir, proposal });
  assert.equal(blockedRes.ok, false);
  assert.equal(blockedRes.exitCode, 3);
  assert.equal(blockedRes.code, "INCOMPLETE_TRANSACTION_EXISTS");

  // Recovery without force refuses to overwrite concurrent edit; with force restores cleanly
  const safeRecover = recoverInterruptedTransaction({
    projectDir,
    transactionId: "tx-conflict-01",
    forceOverwriteConcurrent: false,
  });
  assert.equal(safeRecover.ok, false);
  assert.equal(safeRecover.status, "RECOVERY_REQUIRED");
  assert.equal(fs.readFileSync(path.join(projectDir, "src/tokens.css"), "utf8"), userEditText);

  const forcedRecover = recoverInterruptedTransaction({
    projectDir,
    transactionId: "tx-conflict-01",
    forceOverwriteConcurrent: true,
  });
  assert.equal(forcedRecover.ok, true);
  assert.equal(forcedRecover.status, "ROLLED_BACK");
  assert.equal(forcedRecover.rollbackVerifiedShaMatch, true);
  assert.deepEqual(inspectIncompleteTransactions(projectDir), []);
});

test("crash recovery detects and recovers interrupted transactions across PREPARED, APPLYING, APPLIED, and VERIFYING", async (t) => {
  for (const stage of ["PREPARED", "APPLYING", "APPLIED", "VERIFYING"]) {
    const projectDir = makeTempProject(t, `ff-crash-${stage}-`);
    const proposal = makeMultiFileProposal(projectDir);
    const origTokensSha = hashFileSha256(path.join(projectDir, "src/tokens.css"));
    const origHeroSha = hashFileSha256(path.join(projectDir, "src/hero.css"));

    const txId = `tx-crash-${stage}`;
    const crashRes = await applyPatchTransaction({
      projectDir,
      proposal,
      transactionId: txId,
      simulatedCrashStage: stage,
    });
    assert.equal(crashRes.status, "SIMULATED_CRASH");
    assert.equal(crashRes.state, stage);

    const incomplete = inspectIncompleteTransactions(projectDir);
    assert.equal(incomplete.length, 1);
    assert.equal(incomplete[0].transactionId, txId);
    assert.equal(incomplete[0].state, stage);

    // Subsequent transaction on overlapping targets MUST block with INCOMPLETE_TRANSACTION_EXISTS
    const blocked = await applyPatchTransaction({ projectDir, proposal });
    assert.equal(blocked.exitCode, 3);
    assert.equal(blocked.code, "INCOMPLETE_TRANSACTION_EXISTS");

    // Recover interrupted transaction cleanly
    const recovered = recoverInterruptedTransaction({ projectDir, transactionId: txId });
    assert.equal(recovered.ok, true);
    assert.equal(recovered.status, "ROLLED_BACK");
    assert.equal(recovered.rollbackVerifiedShaMatch, true);
    assert.equal(hashFileSha256(path.join(projectDir, "src/tokens.css")), origTokensSha);
    assert.equal(hashFileSha256(path.join(projectDir, "src/hero.css")), origHeroSha);
    assert.deepEqual(inspectIncompleteTransactions(projectDir), []);
  }
});

test("runHandoffCommand implements apply-patch, returns exit 3 for alpha.7 subcommands, and exit 2 for bad args", async (t) => {
  const projectDir = makeTempProject(t);
  const proposal = makeMultiFileProposal(projectDir);
  const proposalPath = path.join(projectDir, "proposal.json");
  fs.writeFileSync(proposalPath, JSON.stringify(proposal, null, 2));

  // 1. Valid CLI apply-patch without browser (static disk hash verify)
  const applyRes = await runHandoffCommand([
    "apply-patch",
    proposalPath,
    "--project",
    projectDir,
    "--json",
  ]);
  assert.equal(applyRes.exitCode, 0);
  assert.equal(applyRes.envelope.ok, true);
  assert.equal(applyRes.envelope.data.status, "COMMITTED");
  assert.equal(validateEnvelope(applyRes.envelope).valid, true);

  // 2. apply-patch with --dir missing index.html -> rolls back cleanly & returns exit 3 ENVIRONMENT_BLOCKED
  const projectDir2 = makeTempProject(t);
  const proposal2 = makeMultiFileProposal(projectDir2);
  const proposalPath2 = path.join(projectDir2, "proposal.json");
  fs.writeFileSync(proposalPath2, JSON.stringify(proposal2, null, 2));
  const origTokensSha2 = hashFileSha256(path.join(projectDir2, "src/tokens.css"));

  const envBlockedRes = await runHandoffCommand([
    "apply-patch",
    proposalPath2,
    "--project",
    projectDir2,
    "--dir",
    projectDir2,
  ]);
  assert.equal(envBlockedRes.exitCode, 3);
  assert.equal(envBlockedRes.envelope.ok, false);
  assert.equal(envBlockedRes.envelope.data.code, "ENVIRONMENT_BLOCKED");
  assert.equal(envBlockedRes.envelope.data.status, "ROLLED_BACK");
  assert.equal(hashFileSha256(path.join(projectDir2, "src/tokens.css")), origTokensSha2);

  // 3. All alpha.7 subcommands are implemented (no longer NOT_IMPLEMENTED_IN_MILESTONE stubs)
  assert.deepEqual(FUTURE_ALPHA7_SUBCOMMANDS, []);
  const helpRes = await runHandoffCommand(["--help"]);
  assert.equal(helpRes.exitCode, 0);
  assert.equal(helpRes.envelope.data.implementedSubcommands.length, 16);

  // 4. Unknown subcommands / invalid flags -> exit 2 BAD_ARGS
  for (const badArgv of [[], ["bogus"], ["apply-patch"], ["apply-patch", proposalPath, "--unknown-flag"]]) {
    const res = await runHandoffCommand(badArgv);
    assert.equal(res.exitCode, 2, `Expected exit 2 for ${JSON.stringify(badArgv)}`);
    assert.equal(res.envelope.ok, false);
    assert.equal(res.envelope.data.error.code, "BAD_ARGS");
    assert.equal(validateEnvelope(res.envelope).valid, true);
  }
});
