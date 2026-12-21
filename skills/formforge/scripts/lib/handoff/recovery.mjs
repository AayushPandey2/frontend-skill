/**
 * Checkpointed transactional mutation, crash recovery, fresh browser verification,
 * rollback conflict detection, and full adaptive two-agent CLI dispatch for
 * `ff handoff` (v6.0.0-alpha.7).
 *
 * - Zero third-party dependencies (Node.js >=18.18.0 ESM built-ins only).
 * - Never imports lib/surgery/*.
 * - Enforces lock-before-hash-check order, complete pre-mutation checkpoints,
 *   rollback conflict preservation, and read-only rejection for ineligible proposals.
 */
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";
import { ArgParseError, parseArgs } from "../core/args.mjs";
import {
  EXIT_CODES,
  buildEnvelope,
  buildErrorEnvelope,
  createTimer,
} from "../core/contract.mjs";
import { FormforgeError, badArgs } from "../core/errors.mjs";
import {
  hashBufferSha256,
  readJson,
  writeAtomic,
  writeJsonAtomic,
} from "../core/io.mjs";
import {
  assertWritableProjectPath,
  getRuntimePaths,
  resolveProjectRoot,
  safeSlug,
} from "../core/paths.mjs";
import { ALLOWED_EXPERIMENT_VIEWPORTS, createBrowserBackend } from "../verify/backend.mjs";
import { inspectResponsiveMatrix, runProbeV3 } from "../verify/probe-v3.mjs";
import { runA11yVerification } from "../verify/a11y.mjs";
import { acquireLocks, cleanupAbandonedLocks, getLockFilePath, inspectLockDetails, releaseLocks } from "./locks.mjs";
import {
  ELIGIBLE_PATCHABILITY_CLASSES,
  PATCHABILITY_CLASSES,
  checkTargetProtection,
  validatePatchCssContent,
  validatePatchProposal,
} from "./protect.mjs";
import { EXECUTION_STATES, isTerminalExecutionState, transitionExecutionState } from "./state-machine.mjs";
import {
  assignIssue,
  enqueueCriticIssue,
  recordBuilderResponse,
  recordCriticVerification,
  summarizeIssueQueue,
} from "./queue.mjs";
import {
  reallocateStageBudget,
  recordResourceUsage,
  summarizeResourceReport,
} from "./budget.mjs";
import {
  DECISION_OUTCOMES,
  evaluateAdaptiveCycle,
} from "./controller.mjs";
import {
  buildBuilderContextPackage,
  buildCriticContextPackage,
  completeExecutionSession,
  createSessionCheckpoint,
  getHandoffPaths,
  initExecutionSession,
  loadExecutionSession,
  resumeExecutionSession,
  saveExecutionSession,
  sealExecutionSession,
  stopExecutionSession,
} from "./session.mjs";

export const TRANSACTION_STATES = Object.freeze([
  "PREPARED",
  "APPLYING",
  "APPLIED",
  "VERIFYING",
  "COMMITTED",
  "ROLLING_BACK",
  "ROLLED_BACK",
  "RECOVERY_REQUIRED",
]);

export const TERMINAL_TRANSACTION_STATES = Object.freeze([
  "COMMITTED",
  "ROLLED_BACK",
  "RECOVERY_REQUIRED",
]);

export const INCOMPLETE_TRANSACTION_STATES = Object.freeze([
  "PREPARED",
  "APPLYING",
  "APPLIED",
  "VERIFYING",
  "ROLLING_BACK",
]);

export const IMPLEMENTED_HANDOFF_SUBCOMMANDS = Object.freeze([
  "apply-patch",
  "init",
  "status",
  "checkpoint",
  "resume",
  "enqueue",
  "resolve",
  "evaluate",
  "budget",
  "stop",
  "done",
  "seal",
  "lock",
  "unlock",
  "protect",
  "rollback",
]);

export const FUTURE_ALPHA7_SUBCOMMANDS = Object.freeze([]);

const BLOCKING_ISSUE_SEVERITIES = new Set(["BLOCKER", "CRITICAL", "MAJOR"]);

function toPosix(p) {
  return p.split(path.sep).join("/");
}

function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function validateTransactionId(transactionId) {
  if (
    typeof transactionId !== "string" ||
    !/^[a-zA-Z0-9._-]+$/.test(transactionId) ||
    transactionId === "." ||
    transactionId === ".."
  ) {
    throw badArgs(`Invalid transactionId "${String(transactionId)}"`, { transactionId });
  }
}

function generateTransactionId() {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  return `tx-${stamp}-${randomBytes(4).toString("hex")}`;
}

function generateOwnerId() {
  return `ff-handoff-${process.pid}-${randomBytes(4).toString("hex")}`;
}

/**
 * Apply sequential unique-snippet edits to a UTF-8 source string without writing to disk.
 * @param {string} relPath
 * @param {string} originalText
 * @param {Array<{ expectedOriginal: string, replacement: string }>} edits
 */
function computeTargetOutput(relPath, originalText, edits) {
  let working = originalText;
  for (let idx = 0; idx < edits.length; idx += 1) {
    const edit = edits[idx];
    const occurrences = working.split(edit.expectedOriginal).length - 1;
    if (occurrences === 0) {
      return {
        ok: false,
        code: "TARGET_SNIPPET_NOT_FOUND",
        message: `Expected original snippet #${idx + 1} was not found in "${relPath}".`,
        occurrences: 0,
      };
    }
    if (occurrences > 1) {
      return {
        ok: false,
        code: "AMBIGUOUS_TARGET_SNIPPET",
        message: `Expected original snippet #${idx + 1} occurs ${occurrences} times in "${relPath}".`,
        occurrences,
      };
    }
    const pos = working.indexOf(edit.expectedOriginal);
    working =
      working.slice(0, pos) +
      edit.replacement +
      working.slice(pos + edit.expectedOriginal.length);
  }
  const outputBuffer = Buffer.from(working, "utf8");
  return {
    ok: true,
    outputText: working,
    outputBuffer,
    expectedOutputSha256: hashBufferSha256(outputBuffer),
  };
}

/**
 * Read live SHA-256 of a file on disk if present, else null.
 * @param {string} filePath
 * @returns {string | null}
 */
function readLiveSha256(filePath) {
  try {
    const buf = fs.readFileSync(filePath);
    return hashBufferSha256(buf);
  } catch (err) {
    if (err && err.code === "ENOENT") return null;
    throw err;
  }
}

/**
 * Persist an atomic state transition in transaction.json.
 */
function updateTransactionJournal(txPath, projectRoot, patch) {
  const current = readJson(txPath);
  const now = new Date().toISOString();
  const nextState = patch.state ?? current.state;
  const history = Array.isArray(current.history) ? [...current.history] : [];
  if (patch.state && patch.state !== current.state) {
    history.push({
      state: patch.state,
      at: now,
      ...(patch.note ? { note: patch.note } : {}),
    });
  }
  const next = {
    ...current,
    ...patch,
    state: nextState,
    updatedAt: now,
    history,
  };
  writeJsonAtomic(txPath, next, { projectDir: projectRoot });
  return next;
}

/**
 * Create a complete pre-mutation checkpoint in <project>/.formforge/checkpoints/<txId>/.
 * Snapshots all target files into original-files/ and verifies checkpoint readability BEFORE any write.
 *
 * @param {{
 *   projectDir: string,
 *   transactionId: string,
 *   proposal: Record<string, any>,
 *   ownerId?: string | null,
 *   preparedTargets?: Array<Record<string, any>> | null,
 * }} options
 */
export function createTransactionCheckpoint({
  projectDir,
  transactionId,
  proposal,
  ownerId = null,
  preparedTargets = null,
} = {}) {
  const projectRoot = resolveProjectRoot(projectDir);
  validateTransactionId(transactionId);

  if (!isPlainObject(proposal) || !Array.isArray(proposal.targets) || proposal.targets.length === 0) {
    throw badArgs("createTransactionCheckpoint requires a proposal with at least one target", {
      transactionId,
    });
  }

  const runtimePaths = getRuntimePaths(projectRoot);
  const checkpointDir = path.join(runtimePaths.checkpoints, transactionId);
  const originalFilesDir = path.join(checkpointDir, "original-files");
  const manifestPath = path.join(checkpointDir, "manifest.json");
  const transactionPath = path.join(checkpointDir, "transaction.json");

  if (fs.existsSync(checkpointDir)) {
    throw new FormforgeError(
      `Checkpoint directory already exists for transaction "${transactionId}"`,
      "CHECKPOINT_ALREADY_EXISTS",
      EXIT_CODES.BLOCKED,
      { transactionId, checkpointDir },
    );
  }

  const entries = [];
  if (Array.isArray(preparedTargets) && preparedTargets.length > 0) {
    for (const item of preparedTargets) {
      entries.push(item);
    }
  } else {
    for (const target of proposal.targets) {
      const candidate = path.isAbsolute(target.path)
        ? target.path
        : path.resolve(projectRoot, target.path);
      const canonicalPath = assertWritableProjectPath(projectRoot, candidate);
      const relPath = toPosix(path.relative(projectRoot, canonicalPath));
      const originalBuffer = fs.readFileSync(canonicalPath);
      const originalSha256 = hashBufferSha256(originalBuffer);
      let expectedOutputSha256 = originalSha256;

      if (Array.isArray(target.edits) && target.edits.length > 0) {
        const computed = computeTargetOutput(relPath, originalBuffer.toString("utf8"), target.edits);
        if (!computed.ok) {
          throw new FormforgeError(computed.message, computed.code, EXIT_CODES.CHECK_FAILED, {
            path: relPath,
          });
        }
        expectedOutputSha256 = computed.expectedOutputSha256;
      }

      entries.push({
        path: relPath,
        canonicalPath,
        originalBuffer,
        originalSha256,
        baseRevisionSha256: target.baseRevisionSha256 ?? originalSha256,
        expectedOutputSha256,
      });
    }
  }

  entries.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

  fs.mkdirSync(originalFilesDir, { recursive: true });

  const manifestTargets = [];
  for (const entry of entries) {
    const backupRel = toPosix(path.join("original-files", entry.path));
    const backupAbs = path.join(checkpointDir, backupRel);
    writeAtomic(backupAbs, entry.originalBuffer, { projectDir: projectRoot });

    manifestTargets.push({
      path: entry.path,
      canonicalPath: entry.canonicalPath,
      backupRelativePath: backupRel,
      backupPath: backupAbs,
      originalSha256: entry.originalSha256,
      baseRevisionSha256: entry.baseRevisionSha256,
      expectedOutputSha256: entry.expectedOutputSha256,
      bytes: entry.originalBuffer.byteLength,
    });
  }

  const createdAt = new Date().toISOString();
  const manifest = {
    schemaVersion: "1.0.0",
    transactionId,
    projectRoot,
    proposalId: proposal.proposalId ?? null,
    createdAt,
    targets: manifestTargets,
  };

  const transaction = {
    schemaVersion: "1.0.0",
    transactionId,
    ownerId,
    projectRoot,
    proposalId: proposal.proposalId ?? null,
    patchability: proposal.patchability ?? null,
    state: "PREPARED",
    createdAt,
    updatedAt: createdAt,
    history: [{ state: "PREPARED", at: createdAt, note: "Pre-mutation checkpoint written" }],
    targets: manifestTargets.map((t) => ({
      path: t.path,
      originalSha256: t.originalSha256,
      expectedOutputSha256: t.expectedOutputSha256,
    })),
    observedOutputHashes: {},
    rollbackResult: null,
    error: null,
  };

  writeJsonAtomic(manifestPath, manifest, { projectDir: projectRoot });
  writeJsonAtomic(transactionPath, transaction, { projectDir: projectRoot });

  // Verify checkpoint readability and backup SHA-256 integrity before returning
  const readManifest = readJson(manifestPath);
  const readTx = readJson(transactionPath);
  if (!isPlainObject(readManifest) || !isPlainObject(readTx) || readTx.state !== "PREPARED") {
    throw new FormforgeError(
      `Checkpoint verification failed for "${transactionId}"`,
      "CHECKPOINT_CORRUPT",
      EXIT_CODES.INTERNAL_ERROR,
      { transactionId, checkpointDir },
    );
  }
  for (const t of readManifest.targets) {
    const backupBuf = fs.readFileSync(path.join(checkpointDir, t.backupRelativePath));
    if (hashBufferSha256(backupBuf) !== t.originalSha256) {
      throw new FormforgeError(
        `Checkpoint backup SHA-256 mismatch for "${t.path}"`,
        "CHECKPOINT_CORRUPT",
        EXIT_CODES.INTERNAL_ERROR,
        { transactionId, path: t.path },
      );
    }
  }

  return {
    transactionId,
    projectRoot,
    checkpointDir,
    manifestPath,
    transactionPath,
    originalFilesDir,
    manifest: readManifest,
    transaction: readTx,
  };
}

/**
 * Inspect <project>/.formforge/checkpoints/ for any non-terminal or RECOVERY_REQUIRED transactions.
 * Strictly read-only.
 *
 * @param {string} projectDir
 */
export function inspectIncompleteTransactions(projectDir) {
  const projectRoot = resolveProjectRoot(projectDir);
  const runtimePaths = getRuntimePaths(projectRoot);

  if (!fs.existsSync(runtimePaths.checkpoints)) {
    return [];
  }

  const dirs = fs.readdirSync(runtimePaths.checkpoints, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name));

  const incomplete = [];

  for (const dir of dirs) {
    const txId = dir.name;
    const cpDir = path.join(runtimePaths.checkpoints, txId);
    const txPath = path.join(cpDir, "transaction.json");
    const manifestPath = path.join(cpDir, "manifest.json");

    if (!fs.existsSync(txPath)) {
      incomplete.push({
        transactionId: txId,
        state: "CORRUPT_JOURNAL",
        checkpointDir: cpDir,
        blockingTargets: [],
        targets: [],
        recoveryRequired: true,
        isInFlight: true,
        reason: "Missing transaction.json journal",
      });
      continue;
    }

    let tx;
    let manifest = null;
    try {
      tx = readJson(txPath);
      if (fs.existsSync(manifestPath)) {
        manifest = readJson(manifestPath);
      }
    } catch (err) {
      incomplete.push({
        transactionId: txId,
        state: "CORRUPT_JOURNAL",
        checkpointDir: cpDir,
        blockingTargets: [],
        targets: [],
        recoveryRequired: true,
        isInFlight: true,
        reason: err instanceof Error ? err.message : String(err),
      });
      continue;
    }

    const state = tx?.state;
    if (state === "COMMITTED" || state === "ROLLED_BACK") {
      continue;
    }

    const manifestTargets = Array.isArray(manifest?.targets)
      ? manifest.targets
      : Array.isArray(tx?.targets)
        ? tx.targets
        : [];

    const inspectedTargets = manifestTargets.map((t) => {
      const absTarget = path.resolve(projectRoot, t.path);
      const liveSha256 = readLiveSha256(absTarget);
      const observedSha256 = tx?.observedOutputHashes?.[t.path] ?? null;
      let diskState = "UNKNOWN";
      if (liveSha256 === null) {
        diskState = "MISSING";
      } else if (liveSha256 === t.originalSha256) {
        diskState = "ORIGINAL";
      } else if (
        liveSha256 === t.expectedOutputSha256 ||
        (observedSha256 && liveSha256 === observedSha256)
      ) {
        diskState = "APPLIED_PATCH";
      } else {
        diskState = "CONCURRENT_MODIFICATION";
      }
      return {
        path: t.path,
        originalSha256: t.originalSha256,
        expectedOutputSha256: t.expectedOutputSha256,
        liveSha256,
        diskState,
      };
    });

    incomplete.push({
      transactionId: txId,
      state,
      checkpointDir: cpDir,
      createdAt: tx?.createdAt ?? null,
      updatedAt: tx?.updatedAt ?? null,
      recoveryRequired: state === "RECOVERY_REQUIRED",
      isInFlight: INCOMPLETE_TRANSACTION_STATES.includes(state),
      blockingTargets: inspectedTargets.map((t) => t.path),
      targets: inspectedTargets,
    });
  }

  return incomplete;
}

/**
 * Execute conflict-aware rollback of target files from checkpoint original-files/.
 * Checks every target's live on-disk SHA-256 against { originalSha256, expectedOutputSha256, observedSha256 }
 * BEFORE restoring so concurrent external user edits are NEVER silently overwritten.
 */
function performConflictAwareRestore({
  projectRoot,
  checkpointDir,
  manifest,
  observedOutputHashes = {},
  forceOverwriteConcurrent = false,
}) {
  const restoredTargets = [];
  const unchangedOriginalTargets = [];
  const conflictedTargets = [];

  for (const target of manifest.targets) {
    const canonicalPath = assertWritableProjectPath(
      projectRoot,
      path.resolve(projectRoot, target.path),
    );
    const backupAbs = path.join(checkpointDir, target.backupRelativePath);

    let backupBuffer;
    try {
      backupBuffer = fs.readFileSync(backupAbs);
    } catch (err) {
      conflictedTargets.push({
        path: target.path,
        reason: "BACKUP_MISSING_OR_UNREADABLE",
        message: err instanceof Error ? err.message : String(err),
      });
      continue;
    }

    const backupSha = hashBufferSha256(backupBuffer);
    if (backupSha !== target.originalSha256) {
      conflictedTargets.push({
        path: target.path,
        reason: "BACKUP_SHA256_MISMATCH",
        expectedBackupSha256: target.originalSha256,
        actualBackupSha256: backupSha,
      });
      continue;
    }

    const liveSha256 = readLiveSha256(canonicalPath);
    const observedSha = observedOutputHashes?.[target.path] ?? null;

    if (liveSha256 === target.originalSha256) {
      unchangedOriginalTargets.push({
        path: target.path,
        sha256: liveSha256,
      });
      continue;
    }

    const matchesKnownState =
      liveSha256 === target.expectedOutputSha256 ||
      (observedSha && liveSha256 === observedSha);

    if (!matchesKnownState && !forceOverwriteConcurrent) {
      conflictedTargets.push({
        path: target.path,
        reason: "CONCURRENT_EXTERNAL_MODIFICATION",
        liveSha256,
        originalSha256: target.originalSha256,
        expectedOutputSha256: target.expectedOutputSha256,
      });
      continue;
    }

    writeAtomic(canonicalPath, backupBuffer, { projectDir: projectRoot });
    const postRestoreSha256 = readLiveSha256(canonicalPath);
    restoredTargets.push({
      path: target.path,
      restoredFromBackup: target.backupRelativePath,
      sha256: postRestoreSha256,
      shaVerified: postRestoreSha256 === target.originalSha256,
    });
  }

  let rollbackVerifiedShaMatch = conflictedTargets.length === 0;
  if (rollbackVerifiedShaMatch) {
    for (const target of manifest.targets) {
      const absTarget = path.resolve(projectRoot, target.path);
      const currentSha = readLiveSha256(absTarget);
      if (currentSha !== target.originalSha256) {
        rollbackVerifiedShaMatch = false;
        break;
      }
    }
  }

  return {
    restoredTargets,
    unchangedOriginalTargets,
    conflictedTargets,
    rollbackConflict: conflictedTargets.length > 0,
    recoveryRequired: conflictedTargets.length > 0 || !rollbackVerifiedShaMatch,
    rollbackVerifiedShaMatch,
  };
}

/**
 * Recover an interrupted or RECOVERY_REQUIRED transaction safely without overwriting
 * unexpected concurrent external modifications (unless forceOverwriteConcurrent is true).
 *
 * @param {{
 *   projectDir: string,
 *   transactionId: string,
 *   forceOverwriteConcurrent?: boolean,
 * }} options
 */
export function recoverInterruptedTransaction({
  projectDir,
  transactionId,
  forceOverwriteConcurrent = false,
} = {}) {
  const projectRoot = resolveProjectRoot(projectDir);
  validateTransactionId(transactionId);

  const runtimePaths = getRuntimePaths(projectRoot);
  const checkpointDir = path.join(runtimePaths.checkpoints, transactionId);
  const txPath = path.join(checkpointDir, "transaction.json");
  const manifestPath = path.join(checkpointDir, "manifest.json");

  if (!fs.existsSync(txPath) || !fs.existsSync(manifestPath)) {
    throw badArgs(`Transaction checkpoint "${transactionId}" not found`, {
      transactionId,
      checkpointDir,
    });
  }

  const tx = readJson(txPath);
  const manifest = readJson(manifestPath);

  if (tx.state === "COMMITTED" || tx.state === "ROLLED_BACK") {
    return {
      ok: true,
      alreadyTerminal: true,
      transactionId,
      state: tx.state,
      status: tx.state,
      rollbackConflict: false,
      recoveryRequired: false,
      rollbackVerifiedShaMatch: tx.state === "ROLLED_BACK",
    };
  }

  const targetPaths = (manifest.targets || []).map((t) => t.path);
  const lockHandle = acquireLocks({
    projectDir: projectRoot,
    targets: targetPaths,
    transactionId: `${transactionId}-recover-${randomBytes(3).toString("hex")}`,
    ownerId: generateOwnerId(),
  });

  try {
    updateTransactionJournal(txPath, projectRoot, {
      state: "ROLLING_BACK",
      note: "Recovering interrupted transaction",
    });

    const restore = performConflictAwareRestore({
      projectRoot,
      checkpointDir,
      manifest,
      observedOutputHashes: tx.observedOutputHashes || {},
      forceOverwriteConcurrent,
    });

    if (restore.rollbackConflict || !restore.rollbackVerifiedShaMatch) {
      updateTransactionJournal(txPath, projectRoot, {
        state: "RECOVERY_REQUIRED",
        note: "Concurrent external modification prevented clean automatic rollback",
        rollbackResult: restore,
      });
      return {
        ok: false,
        transactionId,
        state: "RECOVERY_REQUIRED",
        status: "RECOVERY_REQUIRED",
        code: "ROLLBACK_CONFLICT",
        ...restore,
      };
    }

    updateTransactionJournal(txPath, projectRoot, {
      state: "ROLLED_BACK",
      note: "Interrupted transaction recovered and restored cleanly",
      rollbackResult: restore,
    });

    return {
      ok: true,
      transactionId,
      state: "ROLLED_BACK",
      status: "ROLLED_BACK",
      code: "RECOVERED_TO_ORIGINAL",
      ...restore,
    };
  } finally {
    releaseLocks(lockHandle);
  }
}

/**
 * Compute deterministic fingerprint for a verification issue to filter pre-existing baseline issues.
 */
function fingerprintIssue(issue) {
  if (!issue || typeof issue !== "object") return "";
  return [
    issue.ruleId || "",
    issue.category || "",
    issue.route || "",
    issue.selector || "",
    issue.title || "",
    issue.message || "",
  ].join("|");
}

/**
 * Default live browser verification executed after source files are atomically written.
 */
async function runLivePostPatchVerification({
  projectRoot,
  proposal,
  url,
  dir,
  settleTimeoutMs,
  baselineIssues,
  exactParityRequired,
  cdpUrl,
  backendPreference,
}) {
  let entryUrl = url || null;
  const resolvedDir = dir ? path.resolve(dir) : null;

  if (!entryUrl && resolvedDir) {
    const candidateHtml = path.join(resolvedDir, "index.html");
    if (!fs.existsSync(candidateHtml)) {
      throw new FormforgeError(
        `Directory "${resolvedDir}" does not contain index.html for fresh browser verification.`,
        "ENVIRONMENT_BLOCKED",
        EXIT_CODES.BLOCKED,
        { dir: resolvedDir },
      );
    }
    entryUrl = pathToFileURL(candidateHtml).href;
  }

  const backend = await createBrowserBackend({
    url: entryUrl,
    dir: resolvedDir,
    cdpUrl,
    backend: backendPreference || "auto",
    projectDir: projectRoot,
  });

  let page = null;
  try {
    page = await backend.openPage();
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    if (entryUrl && entryUrl !== "about:blank") {
      try {
        await page.navigate(entryUrl);
      } catch (err) {
        throw new FormforgeError(
          `Failed navigating to ${entryUrl}: ${err instanceof Error ? err.message : String(err)}`,
          "ENVIRONMENT_BLOCKED",
          EXIT_CODES.BLOCKED,
          { url: entryUrl },
        );
      }
    }

    // Wait settle window
    await new Promise((r) => setTimeout(r, Math.min(Math.max(settleTimeoutMs, 50), 500)));

    // 1. Verify zero temporary experiment <style data-formforge-exp> tags remain in DOM
    const leftoverExpTags = await page.evaluate(
      () => document.querySelectorAll("style[data-formforge-exp]").length,
    );

    // 2. Responsive [1440, 768, 320] zero horizontal overflow
    const responsiveRes = await inspectResponsiveMatrix(page, {
      route: "/",
      fullMatrix: false,
      viewports: ALLOWED_EXPERIMENT_VIEWPORTS,
      captureScreenshots: false,
      projectDir: projectRoot,
    });

    // 3. Probe v3 interactive check
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    const probeRes = await runProbeV3(page, {
      route: "/",
      viewport: { width: 1440, height: 900 },
      settleTimeoutMs,
    });

    // 4. WCAG contrast & normative a11y check
    const a11yRes = await runA11yVerification(page, {
      projectDir: projectRoot,
      route: "/",
      viewport: { width: 1440, height: 900 },
      includeReducedMotion: false,
    });

    // 5. Optional MAD pixel parity check if selectedVariantEvidence has a baseline screenshot
    let parityResult = null;
    const variantShotPath = proposal?.selectedVariantEvidence?.screenshotPath;
    if (typeof variantShotPath === "string" && fs.existsSync(variantShotPath)) {
      const runtimePaths = getRuntimePaths(projectRoot);
      const postPatchDir = path.join(runtimePaths.evidence, "post-patch");
      fs.mkdirSync(postPatchDir, { recursive: true });
      const postPatchShot = path.join(
        postPatchDir,
        `post-patch-${safeSlug(proposal.proposalId || "patch")}.png`,
      );
      if (typeof page.captureScreenshot === "function") {
        const pngBuf = await page.captureScreenshot();
        writeAtomic(postPatchShot, pngBuf, { projectDir: projectRoot });
        try {
          const contactSheetMod = await import("../verify/contact-sheet.mjs");
          if (typeof contactSheetMod.compareScreenshotsMad === "function") {
            parityResult = await contactSheetMod.compareScreenshotsMad(
              backend,
              variantShotPath,
              postPatchShot,
              { threshold: exactParityRequired ? 0.0 : 3.0 },
            );
          }
        } catch {
          parityResult = { comparable: false, reason: "CONTACT_SHEET_MODULE_UNAVAILABLE" };
        }
      }
    }

    const baselineSet = new Set(
      (Array.isArray(baselineIssues) ? baselineIssues : []).map(fingerprintIssue).filter(Boolean),
    );

    const allIssues = [
      ...(responsiveRes.issues || []),
      ...(probeRes.issues || []),
      ...(a11yRes.issues || []),
    ];

    const newIssues = allIssues.filter((issue) => !baselineSet.has(fingerprintIssue(issue)));
    const newBlockingIssues = newIssues.filter(
      (i) => i.status === "CONFIRMED" && BLOCKING_ISSUE_SEVERITIES.has(i.severity),
    );

    const parityFailed = exactParityRequired
      ? !parityResult || parityResult.comparable !== true || parityResult.parityPassed !== true
      : Boolean(parityResult && parityResult.comparable === true && parityResult.parityPassed === false);

    const ok =
      leftoverExpTags === 0 &&
      newBlockingIssues.length === 0 &&
      !parityFailed;

    return {
      ok,
      leftoverExpStyleTags: leftoverExpTags,
      responsive: {
        viewportsTested: responsiveRes.viewportsTested,
        issueCount: (responsiveRes.issues || []).length,
      },
      probe: {
        discoveredCount: probeRes.discoveredCount,
        probedCount: probeRes.probedCount,
        issueCount: (probeRes.issues || []).length,
      },
      accessibility: {
        ok: a11yRes.ok,
        wcagFailedCount: a11yRes.contrast?.wcagNormative?.failedCount ?? 0,
      },
      parity: parityResult,
      baselineFilteredCount: allIssues.length - newIssues.length,
      newBlockingIssues,
    };
  } finally {
    if (page) {
      try {
        await page.close();
      } catch {
        // Ignore close error
      }
    }
    try {
      await backend.close();
    } catch {
      // Ignore backend close error
    }
  }
}

/**
 * Execute a full transactional patch apply:
 * 1. Reject non-eligible / mixed patchability classes without touching source.
 * 2. Detect incomplete transactions blocking any target.
 * 3. LOCK FIRST (sorted O_EXCL locks).
 * 4. THEN validate paths/protection/CSS & verify live SHA-256 === baseRevisionSha256.
 * 5. Confirm expectedOriginal uniqueness & compute expectedOutputHashes.
 * 6. Write complete pre-mutation checkpoint (PREPARED -> APPLYING).
 * 7. Atomic writes per target (APPLIED -> VERIFYING).
 * 8. Fresh verification (custom verifyFn or live Chromium verification).
 * 9. Commit (COMMITTED) or conflict-aware rollback (ROLLING_BACK -> ROLLED_BACK / RECOVERY_REQUIRED).
 *
 * @param {{
 *   proposal: Record<string, any>,
 *   projectDir?: string | null,
 *   url?: string | null,
 *   dir?: string | null,
 *   settleTimeoutMs?: number,
 *   verifyFn?: ((ctx: any) => Promise<any> | any) | null,
 *   dryRunVerifyFn?: ((ctx: any) => Promise<any> | any) | null,
 *   baselineIssues?: unknown[],
 *   protectedFiles?: string[] | Set<string> | Record<string, unknown>,
 *   allowedFiles?: string[] | Set<string> | null,
 *   simulatedCrashStage?: "PREPARED" | "APPLYING" | "APPLIED" | "VERIFYING" | null,
 *   transactionId?: string | null,
 *   ownerId?: string | null,
 *   exactParityRequired?: boolean,
 *   cdpUrl?: string | null,
 *   backend?: string,
 * }} options
 */
export async function applyPatchTransaction({
  proposal,
  projectDir = null,
  url = null,
  dir = null,
  settleTimeoutMs = 2500,
  verifyFn = null,
  dryRunVerifyFn = null,
  baselineIssues = [],
  protectedFiles = [],
  allowedFiles = null,
  simulatedCrashStage = null,
  transactionId = null,
  ownerId = null,
  exactParityRequired = false,
  cdpUrl = null,
  backend = "auto",
} = {}) {
  if (!isPlainObject(proposal)) {
    throw badArgs("applyPatchTransaction requires a proposal object");
  }

  const projectRoot = resolveProjectRoot(projectDir || proposal.projectDir || process.cwd());
  const effectiveVerifyFn = verifyFn ?? dryRunVerifyFn;
  const txId = transactionId || generateTransactionId();
  validateTransactionId(txId);
  const owner = ownerId || generateOwnerId();

  // 1. Reject non-eligible or mixed patchability classes without touching source
  const hasMixedNonEligibleTarget =
    Array.isArray(proposal.targets) &&
    proposal.targets.some(
      (t) => t && t.patchability !== undefined && !ELIGIBLE_PATCHABILITY_CLASSES.has(t.patchability),
    );

  if (
    !ELIGIBLE_PATCHABILITY_CLASSES.has(proposal.patchability) ||
    proposal.eligibleForAutoApply === false ||
    hasMixedNonEligibleTarget
  ) {
    const blockingStatus = !ELIGIBLE_PATCHABILITY_CLASSES.has(proposal.patchability)
      ? proposal.patchability
      : proposal.targets.find((t) => t && t.patchability && !ELIGIBLE_PATCHABILITY_CLASSES.has(t.patchability))
          ?.patchability || PATCHABILITY_CLASSES.BUILDER_HANDOFF_REQUIRED;

    return {
      ok: false,
      exitCode: EXIT_CODES.CHECK_FAILED,
      status: blockingStatus,
      code: blockingStatus,
      transactionId: txId,
      projectDir: projectRoot,
      mutated: false,
      builderHandoff: proposal.builderHandoff ?? {
        required: true,
        patchability: blockingStatus,
        reason: `Proposal patchability "${blockingStatus}" is not eligible for direct CSS auto-apply.`,
      },
    };
  }

  // Validate proposal contract, traversal/skill-root, protection, baseRevisionSha256 presence, and CSS safety
  const validation = validatePatchProposal(proposal, {
    projectDir: projectRoot,
    protectedFiles,
    allowedFiles,
  });

  if (!validation.valid) {
    const blockedErr = validation.errors.find((e) => e.exitCode === EXIT_CODES.BLOCKED);
    if (blockedErr) {
      return {
        ok: false,
        exitCode: EXIT_CODES.BLOCKED,
        status: "BLOCKED",
        code: blockedErr.code,
        message: blockedErr.message,
        transactionId: txId,
        projectDir: projectRoot,
        mutated: false,
        errors: validation.errors,
      };
    }

    return {
      ok: false,
      exitCode: EXIT_CODES.CHECK_FAILED,
      status: PATCHABILITY_CLASSES.UNSAFE_TO_PERSIST,
      code: validation.errors[0]?.code || "INVALID_PATCH_PROPOSAL",
      message: validation.errors[0]?.message || "Patch proposal validation failed.",
      transactionId: txId,
      projectDir: projectRoot,
      mutated: false,
      errors: validation.errors,
    };
  }

  // Resolve sorted relative paths for lock & conflict detection (reject duplicate target files)
  const targetRelPaths = [];
  const seenTargetSet = new Set();
  for (const target of proposal.targets) {
    const canonical = assertWritableProjectPath(
      projectRoot,
      path.isAbsolute(target.path) ? target.path : path.resolve(projectRoot, target.path),
    );
    const relPosix = toPosix(path.relative(projectRoot, canonical));
    if (seenTargetSet.has(relPosix)) {
      return {
        ok: false,
        exitCode: EXIT_CODES.CHECK_FAILED,
        status: PATCHABILITY_CLASSES.UNSAFE_TO_PERSIST,
        code: "DUPLICATE_PATCH_TARGET",
        message: `Patch proposal lists target file "${relPosix}" more than once; combine edits into a single target entry.`,
        transactionId: txId,
        projectDir: projectRoot,
        mutated: false,
      };
    }
    seenTargetSet.add(relPosix);
    targetRelPaths.push(relPosix);
  }
  const sortedRelPaths = [...targetRelPaths].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const targetSet = new Set(sortedRelPaths);

  // 2. Detect incomplete transaction journals blocking any target BEFORE acquiring locks or mutating
  const incomplete = inspectIncompleteTransactions(projectRoot);
  const blockingTransactions = incomplete.filter(
    (entry) =>
      entry.blockingTargets.length === 0 ||
      entry.blockingTargets.some((t) => targetSet.has(t)),
  );
  if (blockingTransactions.length > 0) {
    return {
      ok: false,
      exitCode: EXIT_CODES.BLOCKED,
      status: "BLOCKED",
      code: "INCOMPLETE_TRANSACTION_EXISTS",
      message: `Incomplete transaction journal (${blockingTransactions.map((b) => `${b.transactionId}:${b.state}`).join(", ")}) blocks target files.`,
      transactionId: txId,
      projectDir: projectRoot,
      mutated: false,
      blockingTransactions,
    };
  }

  // 3. LOCK FIRST (sorted O_EXCL locks)
  let lockHandle;
  try {
    lockHandle = acquireLocks({
      projectDir: projectRoot,
      targets: sortedRelPaths,
      transactionId: txId,
      ownerId: owner,
    });
  } catch (err) {
    if (err instanceof FormforgeError) {
      return {
        ok: false,
        exitCode: err.exitCode,
        status: "BLOCKED",
        code: err.code,
        message: err.message,
        details: err.details,
        transactionId: txId,
        projectDir: projectRoot,
        mutated: false,
      };
    }
    throw err;
  }

  let checkpoint = null;
  let mutatedAny = false;
  const observedOutputHashes = {};

  try {
    // 4. THEN RE-RESOLVE PATHS, RE-CHECK PROTECTION/CSS, AND VERIFY LIVE SHA-256 === baseRevisionSha256
    const preparedTargets = [];
    const staleTargets = [];

    // Sort proposal.targets deterministically to match lock ordering
    const sortedProposalTargets = [...proposal.targets].sort((a, b) => {
      const ra = toPosix(
        path.relative(
          projectRoot,
          assertWritableProjectPath(
            projectRoot,
            path.isAbsolute(a.path) ? a.path : path.resolve(projectRoot, a.path),
          ),
        ),
      );
      const rb = toPosix(
        path.relative(
          projectRoot,
          assertWritableProjectPath(
            projectRoot,
            path.isAbsolute(b.path) ? b.path : path.resolve(projectRoot, b.path),
          ),
        ),
      );
      return ra < rb ? -1 : ra > rb ? 1 : 0;
    });

    for (const target of sortedProposalTargets) {
      const protection = checkTargetProtection({
        projectDir: projectRoot,
        targetPath: target.path,
        protectedFiles,
        allowedFiles,
      });
      if (!protection.allowed) {
        return {
          ok: false,
          exitCode: EXIT_CODES.CHECK_FAILED,
          status: PATCHABILITY_CLASSES.UNSAFE_TO_PERSIST,
          code: protection.code || "PROTECTED_TARGET",
          message: protection.reason,
          transactionId: txId,
          projectDir: projectRoot,
          mutated: false,
        };
      }

      for (const edit of target.edits) {
        const cssCheck = validatePatchCssContent(edit.replacement, {
          siteOrigin: proposal.siteOrigin ?? null,
        });
        if (!cssCheck.valid) {
          return {
            ok: false,
            exitCode: EXIT_CODES.CHECK_FAILED,
            status: PATCHABILITY_CLASSES.UNSAFE_TO_PERSIST,
            code: cssCheck.violations[0]?.code || "UNSAFE_CSS_PAYLOAD",
            message: cssCheck.violations.map((v) => v.message).join("; "),
            transactionId: txId,
            projectDir: projectRoot,
            mutated: false,
          };
        }
      }

      let originalBuffer;
      try {
        originalBuffer = fs.readFileSync(protection.canonicalPath);
      } catch (err) {
        if (err && err.code === "ENOENT") {
          staleTargets.push({
            path: protection.relativePath,
            expectedSha256: target.baseRevisionSha256,
            actualSha256: null,
            reason: "FILE_MISSING",
          });
          continue;
        }
        throw err;
      }

      const liveSha256 = hashBufferSha256(originalBuffer);
      if (liveSha256 !== target.baseRevisionSha256) {
        staleTargets.push({
          path: protection.relativePath,
          expectedSha256: target.baseRevisionSha256,
          actualSha256: liveSha256,
        });
        continue;
      }

      // 5. Confirm expectedOriginal uniqueness & compute expectedOutputSha256
      const computed = computeTargetOutput(
        protection.relativePath,
        originalBuffer.toString("utf8"),
        target.edits,
      );
      if (!computed.ok) {
        return {
          ok: false,
          exitCode: EXIT_CODES.CHECK_FAILED,
          status: computed.code,
          code: computed.code,
          message: computed.message,
          transactionId: txId,
          projectDir: projectRoot,
          mutated: false,
        };
      }

      preparedTargets.push({
        path: protection.relativePath,
        canonicalPath: protection.canonicalPath,
        originalBuffer,
        originalSha256: liveSha256,
        baseRevisionSha256: target.baseRevisionSha256,
        outputBuffer: computed.outputBuffer,
        expectedOutputSha256: computed.expectedOutputSha256,
      });
    }

    if (staleTargets.length > 0) {
      return {
        ok: false,
        exitCode: EXIT_CODES.CHECK_FAILED,
        status: "STALE_SOURCE_CONFLICT",
        code: "STALE_SOURCE_CONFLICT",
        message: `Live file SHA-256 differs from proposal baseRevisionSha256 for ${staleTargets.map((s) => s.path).join(", ")}.`,
        transactionId: txId,
        projectDir: projectRoot,
        mutated: false,
        staleTargets,
      };
    }

    // 6. Write COMPLETE pre-mutation checkpoint (PREPARED -> APPLYING)
    checkpoint = createTransactionCheckpoint({
      projectDir: projectRoot,
      transactionId: txId,
      ownerId: owner,
      proposal,
      preparedTargets,
    });

    if (simulatedCrashStage === "PREPARED") {
      return {
        ok: false,
        exitCode: EXIT_CODES.INTERNAL_ERROR,
        status: "SIMULATED_CRASH",
        code: "SIMULATED_CRASH_PREPARED",
        transactionId: txId,
        state: "PREPARED",
        checkpointDir: checkpoint.checkpointDir,
        mutated: false,
      };
    }

    updateTransactionJournal(checkpoint.transactionPath, projectRoot, {
      state: "APPLYING",
      note: "Beginning atomic target writes",
    });

    // 7. Atomic write per target (writeAtomic) & record observedOutputHashes
    let writeFailure = null;
    try {
      for (let i = 0; i < preparedTargets.length; i += 1) {
        const target = preparedTargets[i];
        const written = writeAtomic(target.canonicalPath, target.outputBuffer, {
          projectDir: projectRoot,
        });
        mutatedAny = true;
        observedOutputHashes[target.path] = written.sha256;

        updateTransactionJournal(checkpoint.transactionPath, projectRoot, {
          observedOutputHashes: { ...observedOutputHashes },
        });

        if (simulatedCrashStage === "APPLYING" && (preparedTargets.length === 1 || i === 0)) {
          return {
            ok: false,
            exitCode: EXIT_CODES.INTERNAL_ERROR,
            status: "SIMULATED_CRASH",
            code: "SIMULATED_CRASH_APPLYING",
            transactionId: txId,
            state: "APPLYING",
            checkpointDir: checkpoint.checkpointDir,
            mutated: true,
            observedOutputHashes: { ...observedOutputHashes },
          };
        }
      }
    } catch (err) {
      writeFailure = err;
    }

    if (!writeFailure) {
      updateTransactionJournal(checkpoint.transactionPath, projectRoot, {
        state: "APPLIED",
        observedOutputHashes: { ...observedOutputHashes },
        note: "All targets written atomically",
      });

      if (simulatedCrashStage === "APPLIED") {
        return {
          ok: false,
          exitCode: EXIT_CODES.INTERNAL_ERROR,
          status: "SIMULATED_CRASH",
          code: "SIMULATED_CRASH_APPLIED",
          transactionId: txId,
          state: "APPLIED",
          checkpointDir: checkpoint.checkpointDir,
          mutated: true,
          observedOutputHashes: { ...observedOutputHashes },
        };
      }

      updateTransactionJournal(checkpoint.transactionPath, projectRoot, {
        state: "VERIFYING",
        note: "Starting post-patch verification",
      });

      if (simulatedCrashStage === "VERIFYING") {
        return {
          ok: false,
          exitCode: EXIT_CODES.INTERNAL_ERROR,
          status: "SIMULATED_CRASH",
          code: "SIMULATED_CRASH_VERIFYING",
          transactionId: txId,
          state: "VERIFYING",
          checkpointDir: checkpoint.checkpointDir,
          mutated: true,
          observedOutputHashes: { ...observedOutputHashes },
        };
      }
    }

    // 8. Fresh verification
    let verificationPassed = false;
    let verificationResult = null;
    let verificationError = null;
    let blockedByEnv = false;

    if (!writeFailure) {
      if (typeof effectiveVerifyFn === "function") {
        try {
          verificationResult = await effectiveVerifyFn({
            projectDir: projectRoot,
            proposal,
            transactionId: txId,
            targets: preparedTargets.map((t) => ({
              path: t.path,
              originalSha256: t.originalSha256,
              expectedOutputSha256: t.expectedOutputSha256,
              observedOutputSha256: observedOutputHashes[t.path] ?? null,
            })),
            url,
            dir,
            settleTimeoutMs,
            baselineIssues,
          });
          if (
            verificationResult === false ||
            (verificationResult &&
              (verificationResult.ok === false || verificationResult.passed === false))
          ) {
            if (
              verificationResult?.exitCode === EXIT_CODES.BLOCKED ||
              verificationResult?.blocked === true
            ) {
              blockedByEnv = true;
            }
            verificationError =
              verificationResult?.reason ||
              verificationResult?.message ||
              "Post-patch verification callback failed";
          } else {
            verificationPassed = true;
          }
        } catch (err) {
          if (err instanceof FormforgeError && err.exitCode === EXIT_CODES.BLOCKED) {
            blockedByEnv = true;
          }
          verificationError = err instanceof Error ? err.message : String(err);
        }
      } else if (url || dir || cdpUrl) {
        try {
          verificationResult = await runLivePostPatchVerification({
            projectRoot,
            proposal,
            url,
            dir,
            settleTimeoutMs,
            baselineIssues,
            exactParityRequired,
            cdpUrl,
            backendPreference: backend,
          });
          if (verificationResult.ok) {
            verificationPassed = true;
          } else {
            verificationError = "Live post-patch verification detected regression or parity failure.";
          }
        } catch (err) {
          if (err instanceof FormforgeError && err.exitCode === EXIT_CODES.BLOCKED) {
            blockedByEnv = true;
          }
          verificationError = err instanceof Error ? err.message : String(err);
        }
      } else {
        // Static disk hash verification when no browser target or verifyFn is supplied
        const allMatch = preparedTargets.every(
          (t) => readLiveSha256(t.canonicalPath) === t.expectedOutputSha256,
        );
        if (allMatch) {
          verificationPassed = true;
          verificationResult = { mode: "static-hash", ok: true };
        } else {
          verificationError = "Post-write disk SHA-256 verification failed.";
        }
      }
    } else {
      verificationError =
        writeFailure instanceof Error ? writeFailure.message : String(writeFailure);
    }

    // 9. Verification passed -> COMMITTED
    if (verificationPassed) {
      updateTransactionJournal(checkpoint.transactionPath, projectRoot, {
        state: "COMMITTED",
        note: "Verification passed and patch committed",
      });

      return {
        ok: true,
        exitCode: EXIT_CODES.OK,
        status: "COMMITTED",
        state: "COMMITTED",
        code: "COMMITTED",
        transactionId: txId,
        projectDir: projectRoot,
        checkpointDir: checkpoint.checkpointDir,
        mutated: mutatedAny,
        appliedTargets: preparedTargets.map((t) => ({
          path: t.path,
          originalSha256: t.originalSha256,
          outputSha256: observedOutputHashes[t.path],
        })),
        verification: verificationResult,
        rollbackConflict: false,
        recoveryRequired: false,
      };
    }

    // 10. Write error or verification failure -> conflict-aware ROLLING_BACK
    updateTransactionJournal(checkpoint.transactionPath, projectRoot, {
      state: "ROLLING_BACK",
      error: verificationError,
      note: blockedByEnv
        ? "Environment blocked during verification; rolling back source changes"
        : "REGRESSION_HALT: verification failed; rolling back source changes",
    });

    const restore = performConflictAwareRestore({
      projectRoot,
      checkpointDir: checkpoint.checkpointDir,
      manifest: checkpoint.manifest,
      observedOutputHashes,
      forceOverwriteConcurrent: false,
    });

    if (restore.rollbackConflict || !restore.rollbackVerifiedShaMatch) {
      updateTransactionJournal(checkpoint.transactionPath, projectRoot, {
        state: "RECOVERY_REQUIRED",
        rollbackResult: restore,
        note: "REGRESSION_HALT with ROLLBACK_CONFLICT: concurrent external modification preserved",
      });

      return {
        ok: false,
        exitCode: EXIT_CODES.CHECK_FAILED,
        status: "RECOVERY_REQUIRED",
        state: "RECOVERY_REQUIRED",
        code: "ROLLBACK_CONFLICT",
        message: verificationError || "Rollback halted due to concurrent external modification.",
        transactionId: txId,
        projectDir: projectRoot,
        checkpointDir: checkpoint.checkpointDir,
        mutated: mutatedAny,
        regressionHalt: true,
        ...restore,
        verification: verificationResult,
      };
    }

    if (typeof verificationResult?.reloadOnRollback === "function") {
      await verificationResult.reloadOnRollback();
    }

    updateTransactionJournal(checkpoint.transactionPath, projectRoot, {
      state: "ROLLED_BACK",
      rollbackResult: restore,
      note: blockedByEnv
        ? "Rolled back cleanly after ENVIRONMENT_BLOCKED"
        : "REGRESSION_HALT: rolled back cleanly and verified SHA-256 match",
    });

    return {
      ok: false,
      exitCode: blockedByEnv ? EXIT_CODES.BLOCKED : EXIT_CODES.CHECK_FAILED,
      status: "ROLLED_BACK",
      state: "ROLLED_BACK",
      code: blockedByEnv ? "ENVIRONMENT_BLOCKED" : "REGRESSION_HALT",
      message: verificationError || "Patch verification failed and was rolled back cleanly.",
      transactionId: txId,
      projectDir: projectRoot,
      checkpointDir: checkpoint.checkpointDir,
      mutated: mutatedAny,
      regressionHalt: !blockedByEnv,
      ...restore,
      verification: verificationResult,
    };
  } finally {
    releaseLocks(lockHandle);
  }
}

/**
 * Load a JSON object from a file path or raw JSON string option.
 */
function readJsonInputArg(rawArg, label = "input") {
  if (typeof rawArg !== "string" || !rawArg.trim()) {
    throw badArgs(`Missing required ${label} JSON file path.`);
  }
  const trimmed = rawArg.trim();
  const absPath = path.resolve(trimmed);
  if (fs.existsSync(absPath) && fs.statSync(absPath).isFile()) {
    try {
      return readJson(absPath);
    } catch (err) {
      throw badArgs(
        `Invalid JSON in ${label} file ${absPath}: ${err instanceof Error ? err.message : String(err)}`,
        { [label]: absPath },
      );
    }
  }
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      return JSON.parse(trimmed);
    } catch (err) {
      throw badArgs(`Invalid inline JSON for ${label}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  throw badArgs(`${label} file not found: ${absPath}`, { [label]: absPath });
}

function resolveOptionalProjectDir(projectOpt) {
  if (projectOpt === undefined || projectOpt === null) {
    return resolveProjectRoot(process.cwd());
  }
  const resolved = path.resolve(String(projectOpt).trim());
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
    throw badArgs(`Project directory does not exist for --project: ${resolved}`, {
      flag: "--project",
      projectDir: resolved,
    });
  }
  return resolveProjectRoot(resolved);
}

/**
 * Keep key handoff fields inline even when large payloads offload (> 4096 bytes).
 */
function handoffSummaryProjector(data) {
  const out = { summary: true };
  for (const key of [
    "subcommand",
    "taskId",
    "runId",
    "state",
    "executionMode",
    "workflowMode",
    "scope",
    "budgetProfile",
    "status",
    "code",
    "decision",
    "recommendedNextState",
    "recommendedAction",
    "checkpointId",
    "sessionPath",
    "sealPath",
    "sealSha256",
    "action",
    "deduplicated",
    "reappeared",
    "stopReason",
    "exhausted",
    "breachedDimensions",
    "measuredConsumption",
    "unavailableDimensions",
    "acceptedPatches",
    "rejectedPatches",
    "nextRecommendedAction",
  ]) {
    if (data[key] !== undefined) out[key] = data[key];
  }
  return out;
}

/**
 * CLI handler for `ff handoff <subcommand> ...` (v6.0.0-alpha.7).
 *
 * Implements all 16 subcommands:
 *   apply-patch, init, status, checkpoint, resume, enqueue, resolve, evaluate,
 *   budget, stop, done, seal, lock, unlock, protect, rollback
 *
 * @param {string[]} [argv]
 */
export async function runHandoffCommand(argv = []) {
  const timer = createTimer();

  try {
    if (!Array.isArray(argv) || argv.length === 0) {
      throw badArgs(
        "ff handoff requires a subcommand (e.g., init, status, apply-patch, evaluate, resume, seal).",
        { expected: [...IMPLEMENTED_HANDOFF_SUBCOMMANDS] },
      );
    }

    const [subcommand, ...restArgv] = argv;

    if (subcommand === "--help") {
      const envelope = await buildEnvelope({
        command: "handoff",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        data: {
          command: "handoff",
          implementedSubcommands: [...IMPLEMENTED_HANDOFF_SUBCOMMANDS],
          usage: "ff handoff <subcommand> [options] [--project <dir>] [--json]",
        },
      });
      return { envelope, exitCode: envelope.exitCode };
    }

    if (subcommand.startsWith("-")) {
      throw badArgs(`Unknown flag or missing subcommand before "${subcommand}"`, {
        received: subcommand,
      });
    }

    if (!IMPLEMENTED_HANDOFF_SUBCOMMANDS.includes(subcommand)) {
      throw badArgs(
        `Unknown handoff subcommand "${subcommand}". Expected one of: ${IMPLEMENTED_HANDOFF_SUBCOMMANDS.join(", ")}.`,
        {
          subcommand,
          supported: [...IMPLEMENTED_HANDOFF_SUBCOMMANDS],
        },
      );
    }

    // ------------------------------------------------------------------
    // 1. init — Initialize durable adaptive execution session
    // ------------------------------------------------------------------
    if (subcommand === "init") {
      const parsed = parseArgs(restArgv, {
        options: {
          project: { type: "string" },
          "task-id": { type: "string" },
          intent: { type: "string" },
          scope: { type: "string" },
          budget: { type: "string" },
          "input": { type: "string" },
          "execution-mode": { type: "string" },
          "force-two-agent": { type: "boolean", default: false },
          overwrite: { type: "boolean", default: false },
          json: { type: "boolean", default: true },
        },
        positionals: { min: 0, max: 0 },
      });
      const opts = parsed.options;
      const projectDir = resolveOptionalProjectDir(parsed.provided.has("project") ? opts.project : null);
      const spec = parsed.provided.has("input") ? readJsonInputArg(opts.input, "input") : {};

      const initRes = initExecutionSession({
        projectDir,
        taskId: opts["task-id"] ?? spec.taskId ?? null,
        intent: opts.intent ?? spec.intent ?? null,
        scope: opts.scope ?? spec.scope ?? null,
        budgetProfile: opts.budget ?? spec.budgetProfile ?? null,
        requirements: spec.requirements ?? (opts.intent ? [opts.intent] : []),
        designDirection: spec.designDirection ?? null,
        architectureDecisions: spec.architectureDecisions ?? [],
        scopedFiles: spec.scopedFiles ?? [],
        testCommands: spec.testCommands ?? [],
        runningApplication: spec.runningApplication ?? null,
        budgetOverrides: spec.budgetOverrides ?? null,
        plateauConfig: spec.plateauConfig ?? null,
        forceTwoAgent: Boolean(opts["force-two-agent"] || spec.forceTwoAgent),
        executionMode: opts["execution-mode"] ?? spec.executionMode ?? null,
        overwrite: Boolean(opts.overwrite),
      });

      const warnings = initRes.executionModeInfo.warning ? [initRes.executionModeInfo.warning] : [];
      const envelope = await buildEnvelope({
        command: "handoff",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        warnings,
        summaryProjector: handoffSummaryProjector,
        data: {
          subcommand: "init",
          taskId: initRes.session.taskId,
          runId: initRes.session.runId,
          state: initRes.session.state,
          executionMode: initRes.session.executionMode,
          executionModeDetails: initRes.session.executionModeDetails,
          workflowMode: initRes.session.workflowMode,
          scope: initRes.session.scope,
          budgetProfile: initRes.session.budgetProfile,
          sessionPath: initRes.sessionPath,
          checkpointId: initRes.checkpointId,
          resourceReport: summarizeResourceReport(initRes.session.budget, { stopReason: null }),
          builderContext: initRes.builderContext,
          criticContext: initRes.criticContext,
        },
        projectDir,
      });
      return { envelope, exitCode: envelope.exitCode, projectDir };
    }

    // ------------------------------------------------------------------
    // 2. status — Inspect durable state, queue, budget, and contexts
    // ------------------------------------------------------------------
    if (subcommand === "status") {
      const parsed = parseArgs(restArgv, {
        options: {
          project: { type: "string" },
          "include-context": { type: "boolean", default: false },
          json: { type: "boolean", default: true },
        },
        positionals: { min: 0, max: 0 },
      });
      const projectDir = resolveOptionalProjectDir(parsed.provided.has("project") ? parsed.options.project : null);
      const { session, sessionPath } = loadExecutionSession(projectDir);
      const data = {
        subcommand: "status",
        taskId: session.taskId,
        runId: session.runId,
        state: session.state,
        executionMode: session.executionMode,
        executionModeDetails: session.executionModeDetails,
        workflowMode: session.workflowMode,
        sessionPath,
        lastCheckpointId: session.lastCheckpointId,
        issueSummary: summarizeIssueQueue(session.issues),
        resourceReport: summarizeResourceReport(session.budget, { stopReason: session.stopReason }),
        appliedPatchesCount: (session.appliedPatches || []).length,
        pendingPatchesCount: (session.pendingPatches || []).length,
        cycleCount: (session.cycleHistory || []).length,
        humanIntervention: session.humanIntervention,
        nextRecommendedAction: session.nextRecommendedAction,
        stopReason: session.stopReason,
        sealed: Boolean(session.sealed),
        sealPath: session.sealPath || null,
      };
      if (parsed.options["include-context"]) {
        data.builderContext = buildBuilderContextPackage(session);
        data.criticContext = buildCriticContextPackage(session);
      }
      const envelope = await buildEnvelope({
        command: "handoff",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        summaryProjector: handoffSummaryProjector,
        data,
        projectDir,
      });
      return { envelope, exitCode: envelope.exitCode, projectDir };
    }

    // ------------------------------------------------------------------
    // 3. checkpoint — Save immutable workspace + session snapshot
    // ------------------------------------------------------------------
    if (subcommand === "checkpoint") {
      const parsed = parseArgs(restArgv, {
        options: {
          project: { type: "string" },
          label: { type: "string" },
          json: { type: "boolean", default: true },
        },
        positionals: { min: 0, max: 0 },
      });
      const projectDir = resolveOptionalProjectDir(parsed.provided.has("project") ? parsed.options.project : null);
      const cp = createSessionCheckpoint(projectDir, {
        label: parsed.options.label || "manual",
      });
      const envelope = await buildEnvelope({
        command: "handoff",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        data: {
          subcommand: "checkpoint",
          taskId: cp.session.taskId,
          state: cp.session.state,
          executionMode: cp.session.executionMode,
          checkpointId: cp.checkpointId,
          checkpointPath: cp.checkpointPath,
          gitAvailable: cp.workspaceSnapshot.gitAvailable,
          headSha: cp.workspaceSnapshot.headSha,
        },
        projectDir,
      });
      return { envelope, exitCode: envelope.exitCode, projectDir };
    }

    // ------------------------------------------------------------------
    // 4. resume — 9-step safe recovery & context reconstruction
    // ------------------------------------------------------------------
    if (subcommand === "resume") {
      const parsed = parseArgs(restArgv, {
        options: {
          project: { type: "string" },
          checkpoint: { type: "string" },
          "acknowledge-drift": { type: "boolean", default: false },
          json: { type: "boolean", default: true },
        },
        positionals: { min: 0, max: 0 },
      });
      const projectDir = resolveOptionalProjectDir(parsed.provided.has("project") ? parsed.options.project : null);
      const res = resumeExecutionSession(projectDir, {
        checkpointId: parsed.options.checkpoint || null,
        acknowledgeDrift: Boolean(parsed.options["acknowledge-drift"]),
      });
      const envelope = await buildEnvelope({
        command: "handoff",
        ok: Boolean(res.ok),
        exitCode: res.exitCode,
        durationMs: timer.elapsedMs(),
        warnings: res.warnings || [],
        summaryProjector: handoffSummaryProjector,
        data: {
          subcommand: "resume",
          status: res.status,
          code: res.code,
          ...(res.message ? { message: res.message } : {}),
          ...(res.session
            ? {
                taskId: res.session.taskId,
                state: res.session.state,
                executionMode: res.session.executionMode,
                workflowMode: res.session.workflowMode,
                nextRecommendedAction: res.session.nextRecommendedAction,
              }
            : {}),
          ...(res.recovery ? { recovery: res.recovery } : { findings: res.findings || [] }),
          ...(res.builderContext ? { builderContext: res.builderContext } : {}),
          ...(res.criticContext ? { criticContext: res.criticContext } : {}),
        },
        projectDir,
      });
      return { envelope, exitCode: envelope.exitCode, projectDir };
    }

    // ------------------------------------------------------------------
    // 5. enqueue — Validate & enqueue a Critic Report (with dedupe/reopen)
    // ------------------------------------------------------------------
    if (subcommand === "enqueue") {
      const parsed = parseArgs(restArgv, {
        options: {
          project: { type: "string" },
          input: { type: "string" },
          assign: { type: "string" },
          json: { type: "boolean", default: true },
        },
        positionals: { min: 0, max: 1, names: ["report-file"] },
      });
      const projectDir = resolveOptionalProjectDir(parsed.provided.has("project") ? parsed.options.project : null);
      const rawRef = parsed.options.input ?? parsed.positionals[0];
      const report = readJsonInputArg(rawRef, "report");
      const { session } = loadExecutionSession(projectDir);
      if (session.sealed === true || isTerminalExecutionState(session.state)) {
        throw new FormforgeError(
          `Cannot enqueue issue on ${session.sealed ? "sealed" : "terminal"} session in state "${session.state}".`,
          "SESSION_TERMINAL_OR_SEALED",
          EXIT_CODES.CHECK_FAILED,
          { state: session.state, sealed: Boolean(session.sealed) },
        );
      }

      const enqueued = enqueueCriticIssue(session.issues, report, {
        expectedTaskId: session.taskId,
        actor: "critic",
      });
      let nextIssues = enqueued.issues;
      let finalIssue = enqueued.issue;
      if (parsed.options.assign) {
        const assigned = assignIssue(nextIssues, finalIssue.id, {
          assignee: parsed.options.assign,
          nextState: "ASSIGNED",
          actor: "controller",
        });
        nextIssues = assigned.issues;
        finalIssue = assigned.issue;
      }

      let nextSession = {
        ...session,
        issues: nextIssues,
        updatedAt: new Date().toISOString(),
      };
      if (nextSession.state === EXECUTION_STATES.PLANNING) {
        nextSession = transitionExecutionState(nextSession, EXECUTION_STATES.BUILDING, { actor: "controller", reason: "Advancing to active critique" });
        nextSession = transitionExecutionState(nextSession, EXECUTION_STATES.BROWSER_INSPECTION, { actor: "critic", reason: "Inspection performed" });
        nextSession = transitionExecutionState(nextSession, EXECUTION_STATES.CRITIQUE_PENDING, { actor: "critic", reason: "Critic issue enqueued" });
      } else if (nextSession.state === EXECUTION_STATES.BUILDING) {
        nextSession = transitionExecutionState(nextSession, EXECUTION_STATES.BROWSER_INSPECTION, { actor: "critic", reason: "Inspection performed" });
        nextSession = transitionExecutionState(nextSession, EXECUTION_STATES.CRITIQUE_PENDING, { actor: "critic", reason: "Critic issue enqueued" });
      } else if (nextSession.state === EXECUTION_STATES.BROWSER_INSPECTION) {
        nextSession = transitionExecutionState(nextSession, EXECUTION_STATES.CRITIQUE_PENDING, { actor: "critic", reason: "Critic issue enqueued" });
      }
      saveExecutionSession(projectDir, nextSession);

      const envelope = await buildEnvelope({
        command: "handoff",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        summaryProjector: handoffSummaryProjector,
        data: {
          subcommand: "enqueue",
          taskId: nextSession.taskId,
          executionMode: nextSession.executionMode,
          action: enqueued.action,
          deduplicated: enqueued.deduplicated,
          reappeared: enqueued.reappeared,
          issue: finalIssue,
          issueSummary: summarizeIssueQueue(nextIssues),
        },
        projectDir,
      });
      return { envelope, exitCode: envelope.exitCode, projectDir };
    }

    // ------------------------------------------------------------------
    // 6. resolve — Record Builder Response or independent Critic Verification
    // ------------------------------------------------------------------
    if (subcommand === "resolve") {
      const parsed = parseArgs(restArgv, {
        options: {
          project: { type: "string" },
          input: { type: "string" },
          actor: { type: "string", default: "builder" },
          json: { type: "boolean", default: true },
        },
        positionals: { min: 0, max: 1, names: ["message-file"] },
      });
      const projectDir = resolveOptionalProjectDir(parsed.provided.has("project") ? parsed.options.project : null);
      const rawRef = parsed.options.input ?? parsed.positionals[0];
      const msg = readJsonInputArg(rawRef, "message");
      const actor = String(parsed.options.actor || "builder").trim().toLowerCase();
      const { session } = loadExecutionSession(projectDir);
      if (session.sealed === true || isTerminalExecutionState(session.state)) {
        throw new FormforgeError(
          `Cannot resolve issue on ${session.sealed ? "sealed" : "terminal"} session in state "${session.state}".`,
          "SESSION_TERMINAL_OR_SEALED",
          EXIT_CODES.CHECK_FAILED,
          { state: session.state, sealed: Boolean(session.sealed) },
        );
      }

      const isCriticMode = actor === "critic" || (msg && typeof msg.verdict === "string" && !msg.disposition);
      const resolved = isCriticMode
        ? recordCriticVerification(session.issues, msg, {
            expectedTaskId: session.taskId,
            actor,
          })
        : recordBuilderResponse(session.issues, msg, {
            expectedTaskId: session.taskId,
            actor,
          });

      let nextSession = {
        ...session,
        issues: resolved.issues,
        updatedAt: new Date().toISOString(),
      };
      if (isCriticMode) {
        if (nextSession.state === EXECUTION_STATES.CRITIQUE_PENDING || nextSession.state === EXECUTION_STATES.REFINEMENT || nextSession.state === EXECUTION_STATES.BROWSER_INSPECTION) {
          nextSession = transitionExecutionState(nextSession, EXECUTION_STATES.VERIFICATION, { actor: "critic", reason: "Critic verification recorded" });
        }
      } else if (resolved.issue.lifecycleState === "READY_FOR_REVIEW") {
        if (nextSession.state === EXECUTION_STATES.CRITIQUE_PENDING) {
          nextSession = transitionExecutionState(nextSession, EXECUTION_STATES.REFINEMENT, { actor: "builder", reason: "Builder responded to issue" });
          nextSession = transitionExecutionState(nextSession, EXECUTION_STATES.VERIFICATION, { actor: "builder", reason: "Fix ready for critic review" });
        } else if (nextSession.state === EXECUTION_STATES.REFINEMENT || nextSession.state === EXECUTION_STATES.BUILDING) {
          nextSession = transitionExecutionState(nextSession, EXECUTION_STATES.VERIFICATION, { actor: "builder", reason: "Fix ready for critic review" });
        }
      }
      saveExecutionSession(projectDir, nextSession);

      const envelope = await buildEnvelope({
        command: "handoff",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        data: {
          subcommand: "resolve",
          taskId: nextSession.taskId,
          executionMode: nextSession.executionMode,
          actor,
          issueId: resolved.issue.id,
          lifecycleState: resolved.issue.lifecycleState,
          issueSummary: summarizeIssueQueue(resolved.issues),
        },
        projectDir,
      });
      return { envelope, exitCode: envelope.exitCode, projectDir };
    }

    // ------------------------------------------------------------------
    // 7. evaluate — Adaptive convergence, plateau & regression decision
    // ------------------------------------------------------------------
    if (subcommand === "evaluate") {
      const parsed = parseArgs(restArgv, {
        options: {
          project: { type: "string" },
          input: { type: "string" },
          apply: { type: "boolean", default: true },
          json: { type: "boolean", default: true },
        },
        positionals: { min: 0, max: 1, names: ["cycle-file"] },
      });
      const projectDir = resolveOptionalProjectDir(parsed.provided.has("project") ? parsed.options.project : null);
      const rawRef = parsed.options.input ?? parsed.positionals[0];
      const cycleInput = readJsonInputArg(rawRef, "cycle");
      const { session } = loadExecutionSession(projectDir);
      if (parsed.options.apply && (session.sealed === true || isTerminalExecutionState(session.state))) {
        throw new FormforgeError(
          `Cannot mutate ${session.sealed ? "sealed" : "terminal"} session in state "${session.state}" via evaluate --apply.`,
          "SESSION_TERMINAL_OR_SEALED",
          EXIT_CODES.CHECK_FAILED,
          { state: session.state, sealed: Boolean(session.sealed) },
        );
      }

      const evaluation = evaluateAdaptiveCycle({ session, cycleInput });
      let updatedSession = session;

      if (parsed.options.apply) {
        updatedSession = {
          ...session,
          cycleHistory: [...(session.cycleHistory || []), evaluation.cycleRecord],
          humanIntervention: evaluation.humanIntervention ?? session.humanIntervention,
          nextRecommendedAction: evaluation.recommendedAction,
          updatedAt: evaluation.cycleRecord.at,
        };
        if (
          evaluation.recommendedNextState &&
          evaluation.recommendedNextState !== updatedSession.state &&
          !["CONVERGED", "PARTIALLY_COMPLETE", "QUALITY_BELOW_TARGET", "BUDGET_EXHAUSTED", "REGRESSION_HALTED"].includes(updatedSession.state)
        ) {
          updatedSession = transitionExecutionState(updatedSession, evaluation.recommendedNextState, {
            actor: "controller",
            reason: evaluation.reasons.join(" "),
            at: evaluation.cycleRecord.at,
          });
          if (evaluation.decision !== DECISION_OUTCOMES.CONTINUE) {
            updatedSession.stopReason = evaluation.reasons.join(" ");
          }
        }
        saveExecutionSession(projectDir, updatedSession);
      }

      const envelope = await buildEnvelope({
        command: "handoff",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        summaryProjector: handoffSummaryProjector,
        data: {
          subcommand: "evaluate",
          taskId: updatedSession.taskId,
          executionMode: updatedSession.executionMode,
          state: updatedSession.state,
          decision: evaluation.decision,
          recommendedNextState: evaluation.recommendedNextState,
          recommendedAction: evaluation.recommendedAction,
          reasons: evaluation.reasons,
          plateau: evaluation.plateau,
          regressionSummary: evaluation.regressionSummary,
          humanIntervention: evaluation.humanIntervention,
          resourceReport: summarizeResourceReport(updatedSession.budget, { stopReason: updatedSession.stopReason }),
          issueSummary: evaluation.queueSummary,
        },
        projectDir,
      });
      return { envelope, exitCode: envelope.exitCode, projectDir };
    }

    // ------------------------------------------------------------------
    // 8. budget — Inspect, record usage, or reallocate stage reserves
    // ------------------------------------------------------------------
    if (subcommand === "budget") {
      const parsed = parseArgs(restArgv, {
        options: {
          project: { type: "string" },
          record: { type: "string" },
          reallocate: { type: "string" },
          stage: { type: "string", default: "criticalCorrections" },
          "enforce-hard-limit": { type: "boolean", default: true },
          json: { type: "boolean", default: true },
        },
        positionals: { min: 0, max: 0 },
      });
      const projectDir = resolveOptionalProjectDir(parsed.provided.has("project") ? parsed.options.project : null);
      const { session } = loadExecutionSession(projectDir);
      let nextBudget = session.budget;

      if (parsed.provided.has("reallocate")) {
        const spec = readJsonInputArg(parsed.options.reallocate, "reallocate");
        nextBudget = reallocateStageBudget(nextBudget, spec);
      }
      if ((parsed.provided.has("record") || parsed.provided.has("reallocate")) && (session.sealed === true || isTerminalExecutionState(session.state))) {
        throw new FormforgeError(
          `Cannot mutate budget on ${session.sealed ? "sealed" : "terminal"} session in state "${session.state}".`,
          "SESSION_TERMINAL_OR_SEALED",
          EXIT_CODES.CHECK_FAILED,
          { state: session.state, sealed: Boolean(session.sealed) },
        );
      }

      if (parsed.provided.has("record")) {
        const spec = readJsonInputArg(parsed.options.record, "record");
        const usageDelta = isPlainObject(spec.usage) ? spec.usage : spec;
        const counters = isPlainObject(spec.counters) ? spec.counters : {};
        const rec = recordResourceUsage(nextBudget, usageDelta, {
          stage: spec.stage || parsed.options.stage || "criticalCorrections",
          counters,
          enforceHardLimit: Boolean(parsed.options["enforce-hard-limit"]),
        });
        nextBudget = rec.budget;
      }

      if (nextBudget !== session.budget) {
        saveExecutionSession(projectDir, {
          ...session,
          budget: nextBudget,
          updatedAt: new Date().toISOString(),
        });
      }

      const report = summarizeResourceReport(nextBudget, { stopReason: session.stopReason });
      const envelope = await buildEnvelope({
        command: "handoff",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        summaryProjector: handoffSummaryProjector,
        data: {
          subcommand: "budget",
          taskId: session.taskId,
          executionMode: session.executionMode,
          ...report,
        },
        projectDir,
      });
      return { envelope, exitCode: envelope.exitCode, projectDir };
    }

    // ------------------------------------------------------------------
    // 9. stop — Halt session cleanly with explicit stop state/reason
    // ------------------------------------------------------------------
    if (subcommand === "stop") {
      const parsed = parseArgs(restArgv, {
        options: {
          project: { type: "string" },
          state: { type: "string", default: EXECUTION_STATES.PARTIALLY_COMPLETE },
          reason: { type: "string", default: "Stopped by operator request." },
          json: { type: "boolean", default: true },
        },
        positionals: { min: 0, max: 0 },
      });
      const projectDir = resolveOptionalProjectDir(parsed.provided.has("project") ? parsed.options.project : null);
      const stopped = stopExecutionSession(projectDir, {
        targetState: parsed.options.state,
        reason: parsed.options.reason,
        actor: "human",
      });
      const envelope = await buildEnvelope({
        command: "handoff",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        data: {
          subcommand: "stop",
          taskId: stopped.session.taskId,
          state: stopped.session.state,
          executionMode: stopped.session.executionMode,
          stopReason: stopped.session.stopReason,
          issueSummary: stopped.issueSummary,
          resourceReport: stopped.resourceReport,
        },
        projectDir,
      });
      return { envelope, exitCode: envelope.exitCode, projectDir };
    }

    // ------------------------------------------------------------------
    // 10. done — Complete session as CONVERGED (critic-verified only)
    // ------------------------------------------------------------------
    if (subcommand === "done") {
      const parsed = parseArgs(restArgv, {
        options: {
          project: { type: "string" },
          actor: { type: "string", default: "critic" },
          note: { type: "string", default: "All quality goals independently verified." },
          json: { type: "boolean", default: true },
        },
        positionals: { min: 0, max: 0 },
      });
      const projectDir = resolveOptionalProjectDir(parsed.provided.has("project") ? parsed.options.project : null);
      const completed = completeExecutionSession(projectDir, {
        actor: parsed.options.actor,
        note: parsed.options.note,
      });
      const envelope = await buildEnvelope({
        command: "handoff",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        data: {
          subcommand: "done",
          taskId: completed.session.taskId,
          state: completed.session.state,
          executionMode: completed.session.executionMode,
          stopReason: completed.session.stopReason,
          issueSummary: completed.issueSummary,
          resourceReport: completed.resourceReport,
        },
        projectDir,
      });
      return { envelope, exitCode: envelope.exitCode, projectDir };
    }

    // ------------------------------------------------------------------
    // 11. seal — Persist tamper-evident SHA-256 completion receipt
    // ------------------------------------------------------------------
    if (subcommand === "seal") {
      const parsed = parseArgs(restArgv, {
        options: {
          project: { type: "string" },
          json: { type: "boolean", default: true },
        },
        positionals: { min: 0, max: 0 },
      });
      const projectDir = resolveOptionalProjectDir(parsed.provided.has("project") ? parsed.options.project : null);
      const sealed = sealExecutionSession(projectDir);
      const envelope = await buildEnvelope({
        command: "handoff",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        data: {
          subcommand: "seal",
          taskId: sealed.seal.taskId,
          state: sealed.seal.state,
          executionMode: sealed.seal.executionMode,
          sealPath: sealed.sealPath,
          sealSha256: sealed.seal.sealSha256,
        },
        projectDir,
      });
      return { envelope, exitCode: envelope.exitCode, projectDir };
    }

    // ------------------------------------------------------------------
    // 12. lock — Acquire explicit target file lock(s)
    // ------------------------------------------------------------------
    if (subcommand === "lock") {
      const parsed = parseArgs(restArgv, {
        options: {
          project: { type: "string" },
          owner: { type: "string" },
          tx: { type: "string" },
          "ttl-ms": { type: "number", integer: true, minimum: 1000, maximum: 86400000 },
          json: { type: "boolean", default: true },
        },
        positionals: { min: 1, max: 64, names: ["targets"] },
      });
      const projectDir = resolveOptionalProjectDir(parsed.provided.has("project") ? parsed.options.project : null);
      const lockHandle = acquireLocks({
        projectDir,
        targets: parsed.positionals,
        transactionId: parsed.options.tx || generateTransactionId(),
        ownerId: parsed.options.owner || generateOwnerId(),
        ...(parsed.provided.has("ttl-ms") ? { ttlMs: parsed.options["ttl-ms"] } : {}),
      });
      const envelope = await buildEnvelope({
        command: "handoff",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        data: {
          subcommand: "lock",
          ownerId: lockHandle.ownerId,
          transactionId: lockHandle.transactionId,
          targets: lockHandle.targets,
          expiresAt: lockHandle.expiresAt,
          lockPaths: lockHandle.lockPaths,
        },
        projectDir,
      });
      return { envelope, exitCode: envelope.exitCode, projectDir };
    }

    // ------------------------------------------------------------------
    // 13. unlock — Release matching owned lock(s) or clean abandoned locks
    // ------------------------------------------------------------------
    if (subcommand === "unlock") {
      const parsed = parseArgs(restArgv, {
        options: {
          project: { type: "string" },
          owner: { type: "string" },
          tx: { type: "string" },
          "cleanup-abandoned": { type: "boolean", default: false },
          json: { type: "boolean", default: true },
        },
        positionals: { min: 0, max: 64, names: ["targets"] },
      });
      const projectDir = resolveOptionalProjectDir(parsed.provided.has("project") ? parsed.options.project : null);
      let result;
      if (parsed.options["cleanup-abandoned"] || parsed.positionals.length === 0) {
        result = cleanupAbandonedLocks(projectDir);
      } else {
        if (!parsed.options.owner || !parsed.options.tx) {
          throw badArgs("ff handoff unlock <targets...> requires --owner and --tx (or use --cleanup-abandoned).");
        }
        const locks = parsed.positionals.map((t) => ({
          target: t,
          lockPath: getLockFilePath(projectDir, t),
        }));
        result = releaseLocks({
          ownerId: parsed.options.owner,
          transactionId: parsed.options.tx,
          locks,
        });
      }
      const envelope = await buildEnvelope({
        command: "handoff",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        data: {
          subcommand: "unlock",
          ...result,
        },
        projectDir,
      });
      return { envelope, exitCode: envelope.exitCode, projectDir };
    }

    // ------------------------------------------------------------------
    // 14. protect — Check target protection status
    // ------------------------------------------------------------------
    if (subcommand === "protect") {
      const parsed = parseArgs(restArgv, {
        options: {
          project: { type: "string" },
          json: { type: "boolean", default: true },
        },
        positionals: { min: 1, max: 1, names: ["target-path"] },
      });
      const projectDir = resolveOptionalProjectDir(parsed.provided.has("project") ? parsed.options.project : null);
      const check = checkTargetProtection({
        projectDir,
        targetPath: parsed.positionals[0],
      });
      const envelope = await buildEnvelope({
        command: "handoff",
        ok: check.allowed,
        exitCode: check.allowed ? EXIT_CODES.OK : EXIT_CODES.CHECK_FAILED,
        durationMs: timer.elapsedMs(),
        data: {
          subcommand: "protect",
          ...check,
        },
        projectDir,
      });
      return { envelope, exitCode: envelope.exitCode, projectDir };
    }

    // ------------------------------------------------------------------
    // 15. rollback — Recover/rollback an interrupted transaction checkpoint
    // ------------------------------------------------------------------
    if (subcommand === "rollback") {
      const parsed = parseArgs(restArgv, {
        options: {
          project: { type: "string" },
          "force-overwrite": { type: "boolean", default: false },
          json: { type: "boolean", default: true },
        },
        positionals: { min: 1, max: 1, names: ["transaction-id"] },
      });
      const projectDir = resolveOptionalProjectDir(parsed.provided.has("project") ? parsed.options.project : null);
      const res = recoverInterruptedTransaction({
        projectDir,
        transactionId: parsed.positionals[0],
        forceOverwriteConcurrent: Boolean(parsed.options["force-overwrite"]),
      });
      const envelope = await buildEnvelope({
        command: "handoff",
        ok: Boolean(res.ok),
        exitCode: res.ok ? EXIT_CODES.OK : EXIT_CODES.CHECK_FAILED,
        durationMs: timer.elapsedMs(),
        data: {
          subcommand: "rollback",
          ...res,
        },
        projectDir,
      });
      return { envelope, exitCode: envelope.exitCode, projectDir };
    }

    // ------------------------------------------------------------------
    // 16. apply-patch — Existing alpha.6 transactional apply (+ optional session link)
    // ------------------------------------------------------------------
    const parsed = parseArgs(restArgv, {
      options: {
        project: { type: "string" },
        url: { type: "string" },
        dir: { type: "string" },
        "task-id": { type: "string" },
        "issue-id": { type: "string" },
        "record-session": { type: "boolean", default: false },
        "settle-timeout-ms": { type: "number", integer: true, minimum: 100, maximum: 60000 },
        json: { type: "boolean", default: true },
      },
      positionals: { min: 1, max: 1, names: ["proposal-file"] },
    });

    const opts = parsed.options;
    const proposalFile = path.resolve(parsed.positionals[0]);

    if (!fs.existsSync(proposalFile)) {
      throw badArgs(`Proposal file not found: ${proposalFile}`, {
        proposalFile,
      });
    }

    let proposal;
    try {
      proposal = readJson(proposalFile);
    } catch (err) {
      throw badArgs(
        `Invalid JSON in proposal file ${proposalFile}: ${err instanceof Error ? err.message : String(err)}`,
        { proposalFile },
      );
    }

    if (parsed.provided.has("url")) {
      let parsedUrl;
      try {
        parsedUrl = new URL(String(opts.url || "").trim());
      } catch {
        throw badArgs(`Invalid URL passed to --url: ${opts.url}`, { flag: "--url", url: opts.url });
      }
      if (!["http:", "https:", "file:"].includes(parsedUrl.protocol)) {
        throw badArgs(`Unsupported URL scheme "${parsedUrl.protocol}" for --url`, {
          flag: "--url",
          protocol: parsedUrl.protocol,
        });
      }
    }

    let resolvedDir = null;
    if (parsed.provided.has("dir")) {
      resolvedDir = path.resolve(String(opts.dir || "").trim());
      if (!fs.existsSync(resolvedDir) || !fs.statSync(resolvedDir).isDirectory()) {
        throw badArgs(`Directory does not exist for --dir: ${resolvedDir}`, {
          flag: "--dir",
          dir: resolvedDir,
        });
      }
    }

    let resolvedProject = null;
    if (parsed.provided.has("project")) {
      resolvedProject = path.resolve(String(opts.project || "").trim());
      if (!fs.existsSync(resolvedProject) || !fs.statSync(resolvedProject).isDirectory()) {
        throw badArgs(`Project directory does not exist for --project: ${resolvedProject}`, {
          flag: "--project",
          projectDir: resolvedProject,
        });
      }
    }

    const projectDir = resolveProjectRoot(
      resolvedProject || proposal?.projectDir || resolvedDir || process.cwd(),
    );

    const handoffPaths = getHandoffPaths(projectDir);
    const shouldLinkSession = Boolean(opts["record-session"] || opts["task-id"] || opts["issue-id"]);
    if (shouldLinkSession && fs.existsSync(handoffPaths.sessionPath)) {
      const { session } = loadExecutionSession(projectDir);
      if (session.sealed === true || isTerminalExecutionState(session.state)) {
        throw new FormforgeError(
          `Cannot apply linked patch on ${session.sealed ? "sealed" : "terminal"} session in state "${session.state}".`,
          "SESSION_TERMINAL_OR_SEALED",
          EXIT_CODES.CHECK_FAILED,
          { state: session.state, sealed: Boolean(session.sealed) },
        );
      }
      if (opts["task-id"] && opts["task-id"] !== session.taskId) {
        throw new FormforgeError(
          `Patch --task-id "${opts["task-id"]}" does not match active session taskId "${session.taskId}".`,
          "TASK_ID_MISMATCH",
          EXIT_CODES.CHECK_FAILED,
          { requestedTaskId: opts["task-id"], sessionTaskId: session.taskId },
        );
      }
    }

    const txResult = await applyPatchTransaction({
      proposal,
      projectDir,
      url: parsed.provided.has("url") ? String(opts.url).trim() : null,
      dir: resolvedDir,
      settleTimeoutMs: parsed.provided.has("settle-timeout-ms")
        ? opts["settle-timeout-ms"]
        : 2500,
    });

    if (shouldLinkSession && fs.existsSync(handoffPaths.sessionPath)) {
      try {
        const { session } = loadExecutionSession(projectDir);
        const rec = recordResourceUsage(
          session.budget,
          { toolCalls: 1 },
          {
            stage: "criticalCorrections",
            counters: txResult.ok ? { acceptedPatches: 1 } : { rejectedPatches: 1 },
          },
        );
        const patchEntry = {
          proposalId: proposal.proposalId || null,
          issueId: opts["issue-id"] || proposal.issueId || null,
          transactionId: txResult.transactionId,
          status: txResult.status,
          targets: Array.isArray(proposal.targets) ? proposal.targets.map((t) => t.path) : [],
          at: new Date().toISOString(),
        };
        saveExecutionSession(projectDir, {
          ...session,
          budget: rec.budget,
          appliedPatches: txResult.ok
            ? [...(session.appliedPatches || []), patchEntry]
            : session.appliedPatches || [],
          updatedAt: patchEntry.at,
        });
      } catch {
        // Do not mask patch transaction outcome if optional session telemetry fails
      }
    }

    const envelope = await buildEnvelope({
      command: "handoff",
      ok: Boolean(txResult.ok),
      exitCode: txResult.exitCode,
      durationMs: timer.elapsedMs(),
      data: {
        subcommand: "apply-patch",
        ...txResult,
      },
      projectDir,
    });

    return {
      envelope,
      exitCode: envelope.exitCode,
      projectDir,
    };
  } catch (err) {
    if (err instanceof ArgParseError) {
      const envelope = buildErrorEnvelope({
        command: "handoff",
        code: err.code,
        message: err.message,
        exitCode: EXIT_CODES.BAD_ARGS,
        durationMs: timer.elapsedMs(),
        details: err.details,
      });
      return { envelope, exitCode: envelope.exitCode };
    }
    if (err instanceof FormforgeError) {
      const codeNum = Number.isInteger(err.exitCode) ? err.exitCode : EXIT_CODES.INTERNAL_ERROR;
      const envelope = buildErrorEnvelope({
        command: "handoff",
        code: err.code || "INTERNAL_ERROR",
        message: err.message,
        exitCode: codeNum,
        durationMs: timer.elapsedMs(),
        details: err.details || {},
      });
      return { envelope, exitCode: envelope.exitCode };
    }
    const envelope = buildErrorEnvelope({
      command: "handoff",
      code: "INTERNAL_ERROR",
      message: err instanceof Error ? err.message : String(err),
      exitCode: EXIT_CODES.INTERNAL_ERROR,
      durationMs: timer.elapsedMs(),
    });
    return { envelope, exitCode: envelope.exitCode };
  }
}
