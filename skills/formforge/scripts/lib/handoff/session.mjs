/**
 * Durable execution state, checkpointing, 9-step context recovery,
 * task-specific context reconstruction, completion, and sealing for
 * Formforge v6.0.0-alpha.7.
 *
 * - Zero third-party dependencies (Node.js >=18.18.0 built-ins + lib/core/* only).
 * - Filesystem persistence under <project>/.formforge/handoff/.
 * - Never stores credentials or arbitrary environment variables.
 * - Never blindly replays already-applied patches or overwrites user changes.
 */
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { EXIT_CODES, FormforgeError, badArgs } from "../core/errors.mjs";
import {
  hashBufferSha256,
  hashFileSha256,
  readJson,
  writeJsonAtomic,
} from "../core/io.mjs";
import {
  assertWritableProjectPath,
  getRuntimePaths,
  isPathInside,
  resolveProjectRoot,
  safeSlug,
} from "../core/paths.mjs";
import { validateSchema } from "../core/schema.mjs";
import { routeTask } from "../route/classifier.mjs";
import {
  cleanupAbandonedLocks,
  inspectLockDetails,
  LOCK_STATUSES,
} from "./locks.mjs";
import {
  EXECUTION_STATES,
  isTerminalExecutionState,
  transitionExecutionState,
} from "./state-machine.mjs";
import {
  ISSUE_LIFECYCLE_STATES,
  summarizeIssueQueue,
} from "./queue.mjs";
import {
  allocateBudget,
  summarizeResourceReport,
} from "./budget.mjs";
import {
  detectExecutionMode,
  resolvePlateauConfig,
} from "./controller.mjs";

export const HANDOFF_STATE_SCHEMA_VERSION = "1.0.0";

const SECRET_KEY_RE = /(?:token|secret|password|passwd|api[_-]?key|credential|auth|cookie|private[_-]?key)/i;
const INCOMPLETE_TX_STATES = new Set([
  "PREPARED",
  "APPLYING",
  "APPLIED",
  "VERIFYING",
  "ROLLING_BACK",
]);

function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function toPosix(p) {
  return p.split(path.sep).join("/");
}

/**
 * Return handoff workspace paths under `<project>/.formforge/handoff/`.
 * Does NOT create any directories.
 */
export function getHandoffPaths(projectDir) {
  const projectRoot = resolveProjectRoot(projectDir);
  const runtime = getRuntimePaths(projectRoot);
  const handoffRoot = path.join(runtime.root, "handoff");
  return {
    projectRoot,
    handoffRoot,
    sessionPath: path.join(handoffRoot, "session.json"),
    checkpointsDir: path.join(handoffRoot, "checkpoints"),
    sealPath: path.join(handoffRoot, "seal.json"),
  };
}

/**
 * Strip any secret-like fields recursively before persisting or emitting objects.
 */
export function sanitizeNoSecrets(value) {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeNoSecrets(item));
  }
  if (isPlainObject(value)) {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (SECRET_KEY_RE.test(k)) continue;
      out[k] = sanitizeNoSecrets(v);
    }
    return out;
  }
  return value;
}

/**
 * Capture git HEAD, branch, porcelain status, and SHA-256 digests of scoped files.
 * Gracefully degrades when git is unavailable or the project is not a git repo.
 */
export function captureWorkspaceSnapshot(projectRoot, scopedFiles = []) {
  let gitAvailable = false;
  let headSha = null;
  let branch = null;
  let dirtyFiles = [];

  try {
    const headRes = spawnSync("git", ["rev-parse", "HEAD"], {
      cwd: projectRoot,
      encoding: "utf8",
      timeout: 5000,
    });
    if (headRes.status === 0 && headRes.stdout.trim()) {
      gitAvailable = true;
      headSha = headRes.stdout.trim();
      const brRes = spawnSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], {
        cwd: projectRoot,
        encoding: "utf8",
        timeout: 5000,
      });
      if (brRes.status === 0 && brRes.stdout.trim()) {
        branch = brRes.stdout.trim();
      }
      const stRes = spawnSync("git", ["status", "--porcelain"], {
        cwd: projectRoot,
        encoding: "utf8",
        timeout: 5000,
      });
      if (stRes.status === 0) {
        dirtyFiles = stRes.stdout
          .split(/\r?\n/)
          .map((line) => line.trimEnd())
          .filter(Boolean)
          .slice(0, 100);
      }
    }
  } catch {
    gitAvailable = false;
  }

  const fileHashes = {};
  for (const rel of Array.isArray(scopedFiles) ? scopedFiles : []) {
    if (typeof rel !== "string" || !rel.trim()) continue;
    try {
      const candidate = path.isAbsolute(rel) ? rel : path.resolve(projectRoot, rel);
      const canonical = assertWritableProjectPath(projectRoot, candidate);
      const posixRel = toPosix(path.relative(projectRoot, canonical));
      if (fs.existsSync(canonical) && fs.statSync(canonical).isFile()) {
        fileHashes[posixRel] = hashFileSha256(canonical);
      } else {
        fileHashes[posixRel] = null;
      }
    } catch {
      fileHashes[rel] = null;
    }
  }

  return {
    gitAvailable,
    headSha,
    branch,
    dirtyFiles,
    fileHashes,
    capturedAt: new Date().toISOString(),
  };
}

/**
 * Strictly read-only inspection of incomplete alpha.6 patch transactions under
 * `<project>/.formforge/checkpoints/` without importing recovery.mjs (acyclic graph).
 */
function inspectIncompleteTransactionRecords(projectRoot) {
  const runtime = getRuntimePaths(projectRoot);
  if (!fs.existsSync(runtime.checkpoints)) return [];

  const incomplete = [];
  const entries = fs.readdirSync(runtime.checkpoints, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name));

  for (const dir of entries) {
    const cpDir = path.join(runtime.checkpoints, dir.name);
    const txPath = path.join(cpDir, "transaction.json");
    if (!fs.existsSync(txPath)) {
      incomplete.push({
        transactionId: dir.name,
        state: "CORRUPT_JOURNAL",
        checkpointDir: cpDir,
        recoveryRequired: true,
        isInFlight: true,
      });
      continue;
    }
    try {
      const tx = readJson(txPath);
      const st = tx?.state;
      if (st === "COMMITTED" || st === "ROLLED_BACK") continue;
      incomplete.push({
        transactionId: dir.name,
        state: st || "UNKNOWN",
        checkpointDir: cpDir,
        recoveryRequired: st === "RECOVERY_REQUIRED",
        isInFlight: INCOMPLETE_TX_STATES.has(st),
        targets: Array.isArray(tx?.targets) ? tx.targets.map((t) => t.path) : [],
      });
    } catch {
      incomplete.push({
        transactionId: dir.name,
        state: "CORRUPT_JOURNAL",
        checkpointDir: cpDir,
        recoveryRequired: true,
        isInFlight: true,
      });
    }
  }
  return incomplete;
}

/**
 * Strictly read-only inspection of lock files under `<project>/.formforge/locks/`.
 */
function inspectAllLocks(projectRoot) {
  const runtime = getRuntimePaths(projectRoot);
  if (!fs.existsSync(runtime.locks)) return [];
  return fs
    .readdirSync(runtime.locks, { withFileTypes: true })
    .filter((d) => d.isFile() && d.name.endsWith(".lock"))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((d) => inspectLockDetails(path.join(runtime.locks, d.name)));
}

/**
 * Validate and atomically save `session.json`.
 */
export function saveExecutionSession(projectDir, session) {
  const paths = getHandoffPaths(projectDir);
  const check = validateSchema("execution-state", session);
  if (!check.valid) {
    throw new FormforgeError(
      `Execution state schema validation failed: ${check.errors.map((e) => `${e.instancePath || "/"} ${e.message}`).join("; ")}`,
      "INVALID_EXECUTION_STATE",
      EXIT_CODES.CHECK_FAILED,
      { errors: check.errors },
    );
  }
  writeJsonAtomic(paths.sessionPath, session, { projectDir: paths.projectRoot });
  return { sessionPath: paths.sessionPath, session };
}

/**
 * Load and validate `session.json` cleanly, distinguishing missing, corrupt, and
 * incompatible schema versions.
 */
export function loadExecutionSession(projectDir) {
  const paths = getHandoffPaths(projectDir);
  if (!fs.existsSync(paths.sessionPath)) {
    throw new FormforgeError(
      `No active handoff session found at ${paths.sessionPath}. Run "ff handoff init" first.`,
      "MISSING_SESSION",
      EXIT_CODES.BLOCKED,
      { sessionPath: paths.sessionPath, projectRoot: paths.projectRoot },
    );
  }

  let raw;
  try {
    raw = readJson(paths.sessionPath);
  } catch (err) {
    throw new FormforgeError(
      `Corrupted execution state at ${paths.sessionPath}: ${err instanceof Error ? err.message : String(err)}`,
      "STATE_CORRUPT",
      EXIT_CODES.BLOCKED,
      { sessionPath: paths.sessionPath },
    );
  }

  if (!isPlainObject(raw)) {
    throw new FormforgeError(
      `Corrupted execution state at ${paths.sessionPath}: expected JSON object.`,
      "STATE_CORRUPT",
      EXIT_CODES.BLOCKED,
      { sessionPath: paths.sessionPath },
    );
  }

  if (raw.schemaVersion !== HANDOFF_STATE_SCHEMA_VERSION) {
    throw new FormforgeError(
      `Incompatible execution state schemaVersion "${String(raw.schemaVersion)}" (expected "${HANDOFF_STATE_SCHEMA_VERSION}").`,
      "INCOMPATIBLE_SCHEMA_VERSION",
      EXIT_CODES.BLOCKED,
      {
        foundSchemaVersion: raw.schemaVersion ?? null,
        expectedSchemaVersion: HANDOFF_STATE_SCHEMA_VERSION,
        sessionPath: paths.sessionPath,
      },
    );
  }

  const check = validateSchema("execution-state", raw);
  if (!check.valid) {
    throw new FormforgeError(
      `Execution state at ${paths.sessionPath} failed schema validation: ${check.errors.map((e) => `${e.instancePath || "/"} ${e.message}`).join("; ")}`,
      "STATE_CORRUPT",
      EXIT_CODES.BLOCKED,
      { errors: check.errors, sessionPath: paths.sessionPath },
    );
  }

  return { session: raw, sessionPath: paths.sessionPath, projectRoot: paths.projectRoot };
}

/**
 * Write an immutable durable checkpoint snapshot under `.formforge/handoff/checkpoints/`.
 */
export function createSessionCheckpoint(
  projectDir,
  { label = "checkpoint", session = null, at = new Date().toISOString() } = {},
) {
  const paths = getHandoffPaths(projectDir);
  const current = session || loadExecutionSession(paths.projectRoot).session;
  const stamp = at.replace(/[:.]/g, "-");
  const slug = safeSlug(label, "cp").slice(0, 24);
  const checkpointId = `cp-${stamp}-${slug}-${randomBytes(3).toString("hex")}`;
  const checkpointPath = path.join(paths.checkpointsDir, `${checkpointId}.json`);
  const workspaceSnapshot = captureWorkspaceSnapshot(paths.projectRoot, current.scopedFiles || []);

  const payload = {
    schemaVersion: HANDOFF_STATE_SCHEMA_VERSION,
    checkpointId,
    label,
    createdAt: at,
    taskId: current.taskId,
    runId: current.runId,
    state: current.state,
    workspaceSnapshot,
    sessionSnapshot: sanitizeNoSecrets(current),
  };

  writeJsonAtomic(checkpointPath, payload, { projectDir: paths.projectRoot });

  const updatedSession = {
    ...current,
    lastCheckpointId: checkpointId,
    updatedAt: at,
  };
  saveExecutionSession(paths.projectRoot, updatedSession);

  return {
    checkpointId,
    checkpointPath,
    workspaceSnapshot,
    session: updatedSession,
  };
}

/**
 * Initialize a new durable adaptive execution session and initial checkpoint.
 * Automatically reuses `ff route` (`routeTask`) when scope/budgetProfile are omitted.
 */
export function initExecutionSession({
  projectDir,
  taskId = null,
  intent = null,
  scope = null,
  budgetProfile = null,
  requirements = [],
  designDirection = null,
  architectureDecisions = [],
  scopedFiles = [],
  testCommands = [],
  runningApplication = null,
  budgetOverrides = null,
  plateauConfig = null,
  forceTwoAgent = false,
  executionMode = null,
  env = process.env,
  overwrite = false,
  at = new Date().toISOString(),
} = {}) {
  const paths = getHandoffPaths(projectDir);
  if (fs.existsSync(paths.sessionPath) && !overwrite) {
    throw new FormforgeError(
      `An active handoff session already exists at ${paths.sessionPath}. Use "ff handoff resume", "ff handoff status", or pass --overwrite.`,
      "SESSION_ALREADY_EXISTS",
      EXIT_CODES.BLOCKED,
      { sessionPath: paths.sessionPath },
    );
  }

  let routed = null;
  if ((!scope || !budgetProfile) && typeof intent === "string" && intent.trim()) {
    try {
      routed = routeTask({ intent: intent.trim(), projectDir: paths.projectRoot });
    } catch {
      routed = null;
    }
  }

  const resolvedScope = scope || routed?.scope?.id || routed?.scope || "standard-site";
  const resolvedBudgetProfile =
    budgetProfile || routed?.budgetProfile?.id || routed?.budgetProfile || "standard-site";

  const budget = allocateBudget({
    budgetProfile: resolvedBudgetProfile,
    scope: resolvedScope,
    overrides: budgetOverrides,
    forceTwoAgent,
  });

  const modeInfo = detectExecutionMode({
    env,
    requestedMode: executionMode,
  });

  const effectivePlateau = resolvePlateauConfig(plateauConfig);
  const resolvedTaskId =
    taskId && /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(taskId)
      ? taskId
      : `task-${safeSlug(intent || "formforge", "task").slice(0, 24)}-${randomBytes(3).toString("hex")}`;
  const runId = `run-${at.replace(/[:.]/g, "-")}-${randomBytes(3).toString("hex")}`;

  const normalizedScopedFiles = Array.isArray(scopedFiles)
    ? [...new Set(scopedFiles.map((f) => String(f || "").trim()).filter(Boolean))]
    : [];

  const gitBaseline = captureWorkspaceSnapshot(paths.projectRoot, normalizedScopedFiles);

  const initialState =
    budget.workflowMode === "direct-focused"
      ? EXECUTION_STATES.BUILDING
      : EXECUTION_STATES.PLANNING;

  let session = {
    schemaVersion: HANDOFF_STATE_SCHEMA_VERSION,
    projectRoot: paths.projectRoot,
    taskId: resolvedTaskId,
    runId,
    state: EXECUTION_STATES.INITIALIZING,
    stateHistory: [
      {
        fromState: null,
        toState: EXECUTION_STATES.INITIALIZING,
        actor: "controller",
        reason: "Session initialized.",
        at,
      },
    ],
    executionMode: modeInfo.mode,
    executionModeDetails: {
      concurrentAgentsExecuted: modeInfo.concurrentAgentsExecuted,
      simulated: modeInfo.simulated,
      downgradedFromRequested: modeInfo.downgradedFromRequested,
      warning: modeInfo.warning,
      capabilitiesSnapshot: modeInfo.capabilitiesSnapshot,
    },
    workflowMode: budget.workflowMode,
    scope: resolvedScope,
    budgetProfile: resolvedBudgetProfile,
    intent: typeof intent === "string" && intent.trim() ? intent.trim() : null,
    requirements: sanitizeNoSecrets(Array.isArray(requirements) ? requirements : [requirements].filter(Boolean)),
    designDirection: sanitizeNoSecrets(designDirection ?? null),
    architectureDecisions: sanitizeNoSecrets(Array.isArray(architectureDecisions) ? architectureDecisions : []),
    implementationStatus: {
      stage: initialState,
      summary: "Initialized",
      filesModified: [],
    },
    scopedFiles: normalizedScopedFiles,
    testCommands: Array.isArray(testCommands) ? testCommands.filter((c) => typeof c === "string" && c.trim()) : [],
    runningApplication: isPlainObject(runningApplication) ? sanitizeNoSecrets(runningApplication) : null,
    issues: [],
    lastSuccessfulVerification: null,
    budget,
    plateauConfig: effectivePlateau,
    pendingPatches: [],
    appliedPatches: [],
    browserEvidence: [],
    cycleHistory: [],
    humanIntervention: null,
    gitBaseline,
    nextRecommendedAction:
      budget.workflowMode === "direct-focused"
        ? "Implement the focused change directly and run targeted verification."
        : "Builder: produce implementation plan and initial build, then hand off for independent browser critic inspection.",
    stopReason: null,
    lastCheckpointId: null,
    sealed: false,
    sealPath: null,
    createdAt: at,
    updatedAt: at,
  };

  session = transitionExecutionState(session, initialState, {
    actor: "controller",
    reason:
      budget.workflowMode === "direct-focused"
        ? "Direct-focused fast path selected for small task scope."
        : "Two-agent adaptive workflow initialized.",
    at,
  });

  saveExecutionSession(paths.projectRoot, session);
  const cp = createSessionCheckpoint(paths.projectRoot, { label: "init", session, at });

  return {
    session: cp.session,
    sessionPath: paths.sessionPath,
    checkpointId: cp.checkpointId,
    checkpointPath: cp.checkpointPath,
    executionModeInfo: modeInfo,
    builderContext: buildBuilderContextPackage(cp.session),
    criticContext: buildCriticContextPackage(cp.session),
  };
}

/**
 * Build a compact, task-specific context package for Agent A (Builder).
 * Never dumps the entire repository or conversation history.
 */
export function buildBuilderContextPackage(session) {
  const issues = Array.isArray(session?.issues) ? session.issues : [];
  const openIssues = issues
    .filter((i) =>
      [
        ISSUE_LIFECYCLE_STATES.OPEN,
        ISSUE_LIFECYCLE_STATES.ASSIGNED,
        ISSUE_LIFECYCLE_STATES.IN_PROGRESS,
        ISSUE_LIFECYCLE_STATES.REOPENED,
        ISSUE_LIFECYCLE_STATES.BLOCKED,
      ].includes(i.lifecycleState || ISSUE_LIFECYCLE_STATES.OPEN),
    )
    .map((i) => ({
      id: i.id,
      severity: i.severity,
      category: i.category,
      route: i.route,
      viewport: i.viewport,
      lifecycleState: i.lifecycleState,
      observed: i.observed,
      expected: i.expected,
      recommendedCorrection: i.recommendedCorrection,
      verificationProcedure: i.verificationProcedure,
    }));

  return sanitizeNoSecrets({
    role: "builder",
    taskId: session.taskId,
    state: session.state,
    workflowMode: session.workflowMode,
    executionMode: session.executionMode,
    originalRequirements: session.requirements || [],
    designDecisions: session.designDirection || null,
    architectureDecisions: session.architectureDecisions || [],
    scopedFiles: session.scopedFiles || [],
    openIssues,
    pendingPatches: (session.pendingPatches || []).map((p) => ({
      proposalId: p.proposalId || null,
      issueId: p.issueId || null,
      status: p.status || "PENDING",
      targets: Array.isArray(p.targets) ? p.targets.map((t) => t.path || t) : [],
    })),
    constraints: [
      "Do not modify files outside scopedFiles or protected project boundaries.",
      "Do not self-certify critic verification; move fixes to READY_FOR_REVIEW.",
      "Never write into installed skills/formforge/.",
    ],
    testCommands: session.testCommands || [],
    nextRecommendedAction: session.nextRecommendedAction || null,
  });
}

/**
 * Build a compact, task-specific context package for Agent B (Browser Critic).
 * Never sends the full repository or builder internal monologue.
 */
export function buildCriticContextPackage(session) {
  const issues = Array.isArray(session?.issues) ? session.issues : [];
  const unresolvedFindings = issues
    .filter((i) =>
      ![
        ISSUE_LIFECYCLE_STATES.VERIFIED_RESOLVED,
        ISSUE_LIFECYCLE_STATES.REJECTED,
        ISSUE_LIFECYCLE_STATES.DEFERRED,
      ].includes(i.lifecycleState || ISSUE_LIFECYCLE_STATES.OPEN),
    )
    .map((i) => ({
      id: i.id,
      severity: i.severity,
      category: i.category,
      route: i.route,
      viewport: i.viewport,
      lifecycleState: i.lifecycleState,
      observed: i.observed,
      expected: i.expected,
      verificationProcedure: i.verificationProcedure,
      recurrenceCount: i.recurrenceCount || 1,
      reopenCount: i.reopenCount || 0,
      latestBuilderResponse:
        Array.isArray(i.builderResponses) && i.builderResponses.length > 0
          ? i.builderResponses[i.builderResponses.length - 1]
          : null,
    }));

  const recentChanges = (session.appliedPatches || []).slice(-10).map((p) => ({
    proposalId: p.proposalId || null,
    issueId: p.issueId || null,
    transactionId: p.transactionId || null,
    targets: p.targets || [],
    at: p.at || null,
  }));

  return sanitizeNoSecrets({
    role: "critic",
    taskId: session.taskId,
    state: session.state,
    workflowMode: session.workflowMode,
    executionMode: session.executionMode,
    designIntent: session.designDirection || null,
    runningApplication: session.runningApplication || null,
    focusRoutes: [...new Set(unresolvedFindings.map((f) => f.route).filter(Boolean))],
    focusViewports: unresolvedFindings
      .map((f) => f.viewport)
      .filter(Boolean)
      .slice(0, 8),
    unresolvedFindings,
    recentChanges,
    inspectionCriteria: [
      "Verify visual hierarchy, typography, layout composition, assets, responsiveness, functional correctness, accessibility, and runtime errors.",
      "Attach traceable evidence references (screenshot paths, DOM probes, logs) to every finding or verification verdict.",
      "Do not modify production source files directly.",
    ],
    browserEvidence: (session.browserEvidence || []).slice(-10),
    nextRecommendedAction: session.nextRecommendedAction || null,
  });
}

/**
 * 9-step safe context recovery (Part 7.2) handling all Part 7.4 failure modes.
 */
export function resumeExecutionSession(
  projectDir,
  { checkpointId = null, acknowledgeDrift = false, env = process.env, at = new Date().toISOString() } = {},
) {
  const paths = getHandoffPaths(projectDir);
  const warnings = [];
  const findings = [];

  // Step 1 & 2: Load latest valid execution record (or explicit checkpoint) and validate schema/version
  let loadedSession;
  let baselineSnapshot = null;
  if (checkpointId) {
    if (
      typeof checkpointId !== "string" ||
      !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(checkpointId) ||
      checkpointId.includes("..")
    ) {
      return {
        ok: false,
        exitCode: EXIT_CODES.BAD_ARGS,
        code: "INVALID_CHECKPOINT_ID",
        status: "BLOCKED",
        message: `Invalid checkpointId "${String(checkpointId)}". Expected alphanumeric ID without path separators or "..".`,
        findings: [{ code: "INVALID_CHECKPOINT_ID", checkpointId }],
      };
    }
    const cpPath = path.join(paths.checkpointsDir, `${checkpointId}.json`);
    if (!isPathInside(paths.checkpointsDir, cpPath, { resolveSymlinks: false })) {
      return {
        ok: false,
        exitCode: EXIT_CODES.BAD_ARGS,
        code: "INVALID_CHECKPOINT_ID",
        status: "BLOCKED",
        message: `Checkpoint path escapes checkpoints directory: "${checkpointId}".`,
        findings: [{ code: "INVALID_CHECKPOINT_ID", checkpointId }],
      };
    }
    if (!fs.existsSync(cpPath)) {
      return {
        ok: false,
        exitCode: EXIT_CODES.BLOCKED,
        code: "MISSING_CHECKPOINT",
        status: "BLOCKED",
        message: `Checkpoint "${checkpointId}" not found at ${cpPath}.`,
        findings: [{ code: "MISSING_CHECKPOINT", checkpointId, cpPath }],
      };
    }
    let cp;
    try {
      cp = readJson(cpPath);
    } catch (err) {
      return {
        ok: false,
        exitCode: EXIT_CODES.BLOCKED,
        code: "STATE_CORRUPT",
        status: "BLOCKED",
        message: `Corrupted checkpoint "${checkpointId}": ${err instanceof Error ? err.message : String(err)}`,
        findings: [{ code: "STATE_CORRUPT", checkpointId }],
      };
    }
    if (cp?.schemaVersion !== HANDOFF_STATE_SCHEMA_VERSION) {
      return {
        ok: false,
        exitCode: EXIT_CODES.BLOCKED,
        code: "INCOMPATIBLE_SCHEMA_VERSION",
        status: "BLOCKED",
        message: `Incompatible checkpoint schemaVersion "${String(cp?.schemaVersion)}".`,
        findings: [{ code: "INCOMPATIBLE_SCHEMA_VERSION", found: cp?.schemaVersion ?? null }],
      };
    }
    loadedSession = cp.sessionSnapshot;
    baselineSnapshot = cp.workspaceSnapshot || null;
    const check = validateSchema("execution-state", loadedSession);
    if (!check.valid) {
      return {
        ok: false,
        exitCode: EXIT_CODES.BLOCKED,
        code: "STATE_CORRUPT",
        status: "BLOCKED",
        message: `Checkpoint session snapshot failed schema validation.`,
        findings: [{ code: "STATE_CORRUPT", errors: check.errors }],
      };
    }
  } else {
    try {
      const loaded = loadExecutionSession(paths.projectRoot);
      loadedSession = loaded.session;
      baselineSnapshot = loadedSession.gitBaseline || null;
      if (loadedSession.lastCheckpointId) {
        const cpPath = path.join(paths.checkpointsDir, `${loadedSession.lastCheckpointId}.json`);
        if (fs.existsSync(cpPath)) {
          try {
            const cp = readJson(cpPath);
            if (cp?.workspaceSnapshot) {
              baselineSnapshot = cp.workspaceSnapshot;
            }
          } catch {
            warnings.push(`Latest checkpoint ${loadedSession.lastCheckpointId} could not be read; using session gitBaseline.`);
          }
        }
      }
    } catch (err) {
      return {
        ok: false,
        exitCode: EXIT_CODES.BLOCKED,
        code: err instanceof FormforgeError ? err.code : "STATE_CORRUPT",
        status: "BLOCKED",
        message: err instanceof Error ? err.message : String(err),
        findings: [{ code: err instanceof FormforgeError ? err.code : "STATE_CORRUPT" }],
      };
    }
  }

  // Step 3: Verify referenced files exist
  const missingFiles = [];
  for (const rel of loadedSession.scopedFiles || []) {
    const abs = path.isAbsolute(rel) ? rel : path.resolve(paths.projectRoot, rel);
    if (!fs.existsSync(abs)) missingFiles.push(rel);
  }
  if (typeof loadedSession.designDirection === "string") {
    const ddAbs = path.isAbsolute(loadedSession.designDirection)
      ? loadedSession.designDirection
      : path.resolve(paths.projectRoot, loadedSession.designDirection);
    if (!fs.existsSync(ddAbs)) missingFiles.push(loadedSession.designDirection);
  }
  if (missingFiles.length > 0) {
    findings.push({ code: "MISSING_REFERENCED_FILES", files: missingFiles });
    warnings.push(`Referenced file(s) missing: ${missingFiles.join(", ")}`);
  }

  // Step 4 & 5: Check Git HEAD & working tree drift (preserve user changes)
  const currentSnapshot = captureWorkspaceSnapshot(paths.projectRoot, loadedSession.scopedFiles || []);
  const gitHeadChanged =
    Boolean(baselineSnapshot?.headSha) &&
    Boolean(currentSnapshot.headSha) &&
    baselineSnapshot.headSha !== currentSnapshot.headSha;
  if (gitHeadChanged) {
    findings.push({
      code: "GIT_HEAD_CHANGED",
      baselineHeadSha: baselineSnapshot.headSha,
      currentHeadSha: currentSnapshot.headSha,
    });
    warnings.push(`Git HEAD changed from ${baselineSnapshot.headSha.slice(0, 8)} to ${currentSnapshot.headSha.slice(0, 8)}.`);
  }

  const modifiedFiles = [];
  const baseHashes = baselineSnapshot?.fileHashes || {};
  for (const [rel, oldHash] of Object.entries(baseHashes)) {
    const liveHash = currentSnapshot.fileHashes[rel];
    if (oldHash !== undefined && liveHash !== undefined && oldHash !== liveHash) {
      modifiedFiles.push({ path: rel, baselineSha256: oldHash, liveSha256: liveHash });
    }
  }
  if (modifiedFiles.length > 0) {
    findings.push({
      code: "WORKING_TREE_MODIFIED",
      files: modifiedFiles.map((m) => m.path),
    });
    warnings.push(`Detected external/unexpected modifications in: ${modifiedFiles.map((m) => m.path).join(", ")}.`);
  }

  // Step 6: Reconcile stale locks without deleting ACTIVE or EXPIRED_UNCERTAIN locks
  const lockCleanup = cleanupAbandonedLocks(paths.projectRoot);
  const remainingLocks = inspectAllLocks(paths.projectRoot).map((l) => ({
    lockPath: l.lockPath,
    status: l.status,
    target: l.metadata?.target ?? null,
    ownerId: l.metadata?.ownerId ?? null,
    pid: l.metadata?.pid ?? null,
  }));
  const blockingLocks = remainingLocks.filter(
    (l) => l.status === LOCK_STATUSES.ACTIVE || l.status === LOCK_STATUSES.EXPIRED_UNCERTAIN,
  );
  if (lockCleanup.cleanedCount > 0) {
    findings.push({ code: "STALE_LOCKS_CLEANED", count: lockCleanup.cleanedCount });
  }
  if (blockingLocks.length > 0) {
    findings.push({ code: "ACTIVE_OR_UNCERTAIN_LOCKS", count: blockingLocks.length, locks: blockingLocks });
    warnings.push(`${blockingLocks.length} lock(s) are ACTIVE or EXPIRED_UNCERTAIN and were preserved.`);
  }

  // Step 7: Identify incomplete transactions & already-applied pending patches (never blindly replay!)
  const incompleteTransactions = inspectIncompleteTransactionRecords(paths.projectRoot);
  if (incompleteTransactions.length > 0) {
    findings.push({
      code: "INCOMPLETE_TRANSACTIONS",
      transactions: incompleteTransactions.map((t) => ({ transactionId: t.transactionId, state: t.state })),
    });
    warnings.push(`${incompleteTransactions.length} incomplete patch transaction(s) detected under .formforge/checkpoints/.`);
  }

  const reconciledPendingPatches = [];
  const alreadyAppliedPatches = [];
  for (const patch of loadedSession.pendingPatches || []) {
    const targets = Array.isArray(patch.targets) ? patch.targets : [];
    const allTargetsAlreadyAtExpectedOutput =
      targets.length > 0 &&
      targets.every((t) => {
        if (!t?.path || !t?.expectedOutputSha256) return false;
        const abs = path.isAbsolute(t.path) ? t.path : path.resolve(paths.projectRoot, t.path);
        if (!fs.existsSync(abs)) return false;
        return hashFileSha256(abs) === t.expectedOutputSha256;
      });

    if (allTargetsAlreadyAtExpectedOutput) {
      const doneEntry = {
        ...patch,
        status: "ALREADY_APPLIED",
        detectedAt: at,
      };
      alreadyAppliedPatches.push(doneEntry);
      findings.push({ code: "PATCH_ALREADY_APPLIED", proposalId: patch.proposalId || null });
    } else {
      reconciledPendingPatches.push(patch);
    }
  }

  // Step 8: Assess browser evidence relevance
  const missingArtifacts = [];
  let interruptedBrowserSession = false;
  for (const ev of loadedSession.browserEvidence || []) {
    if (ev?.status === "INTERRUPTED") {
      interruptedBrowserSession = true;
    }
    const evPath = ev?.path || ev?.screenshotPath || null;
    if (typeof evPath === "string" && evPath.trim()) {
      const abs = path.isAbsolute(evPath) ? evPath : path.resolve(paths.projectRoot, evPath);
      if (!fs.existsSync(abs)) {
        missingArtifacts.push(evPath);
      }
    }
  }

  let browserEvidenceStatus = "FRESH";
  if ((loadedSession.browserEvidence || []).length === 0) {
    browserEvidenceStatus = "NONE";
  } else if (interruptedBrowserSession) {
    browserEvidenceStatus = "INTERRUPTED_SESSION";
    findings.push({ code: "INTERRUPTED_BROWSER_SESSION" });
    warnings.push("Previous browser session was interrupted; re-run inspection before trusting visual state.");
  } else if (missingArtifacts.length > 0) {
    browserEvidenceStatus = "MISSING_ARTIFACTS";
    findings.push({ code: "MISSING_EVIDENCE_ARTIFACTS", artifacts: missingArtifacts });
    warnings.push(`Missing browser evidence artifact(s): ${missingArtifacts.join(", ")}`);
  } else if (gitHeadChanged || modifiedFiles.length > 0) {
    browserEvidenceStatus = "STALE_SOURCE_CHANGED";
    warnings.push("Browser evidence may be stale because source files or Git HEAD changed since checkpoint.");
  }

  // Step 9: Determine safe resume state without masking risks or overwriting user edits
  const modeInfo = detectExecutionMode({ env, requestedMode: loadedSession.executionMode });
  const requiresHumanDecision =
    !acknowledgeDrift && (gitHeadChanged || modifiedFiles.length > 0 || blockingLocks.length > 0);
  const needsBlocked =
    blockingLocks.length > 0 ||
    incompleteTransactions.length > 0 ||
    requiresHumanDecision;

  let session = {
    ...loadedSession,
    executionMode: modeInfo.mode,
    executionModeDetails: {
      concurrentAgentsExecuted: modeInfo.concurrentAgentsExecuted,
      simulated: modeInfo.simulated,
      downgradedFromRequested: modeInfo.downgradedFromRequested,
      warning: modeInfo.warning,
      capabilitiesSnapshot: modeInfo.capabilitiesSnapshot,
    },
    pendingPatches: reconciledPendingPatches,
    appliedPatches: [
      ...(loadedSession.appliedPatches || []),
      ...alreadyAppliedPatches.map((p) => ({
        proposalId: p.proposalId || null,
        issueId: p.issueId || null,
        status: "ALREADY_APPLIED_RECONCILED",
        targets: (p.targets || []).map((t) => t.path || t),
        at,
      })),
    ],
    updatedAt: at,
  };

  let safeTargetState = session.state;
  if (!isTerminalExecutionState(session.state)) {
    if (session.state !== EXECUTION_STATES.RECOVERY) {
      session = transitionExecutionState(session, EXECUTION_STATES.RECOVERY, {
        actor: "controller",
        reason: "Resuming execution session from durable checkpoint.",
        at,
      });
    }

    if (needsBlocked) {
      safeTargetState = EXECUTION_STATES.BLOCKED;
      const triggers = [];
      if (modifiedFiles.length > 0 || gitHeadChanged) {
        triggers.push("WOULD_OVERWRITE_USER_CHANGES");
      }
      session.humanIntervention = triggers.length > 0
        ? {
            required: true,
            triggers,
            summary: "Workspace drift or active locks require confirmation before continuing.",
            at,
          }
        : session.humanIntervention;
      session.nextRecommendedAction = "Resolve blocking locks/transactions or acknowledge workspace drift before resuming edits.";
    } else if (
      browserEvidenceStatus === "STALE_SOURCE_CHANGED" ||
      browserEvidenceStatus === "MISSING_ARTIFACTS" ||
      browserEvidenceStatus === "INTERRUPTED_SESSION"
    ) {
      safeTargetState = EXECUTION_STATES.BROWSER_INSPECTION;
      session.nextRecommendedAction = "Re-run browser inspection to refresh stale or missing evidence.";
    } else {
      const prev = loadedSession.state;
      safeTargetState =
        prev === EXECUTION_STATES.RECOVERY || prev === EXECUTION_STATES.BLOCKED
          ? EXECUTION_STATES.REFINEMENT
          : prev === EXECUTION_STATES.INITIALIZING
            ? EXECUTION_STATES.PLANNING
            : prev;
      session.nextRecommendedAction = "Resume from safe checkpoint with reconstructed builder/critic context packages.";
    }

    session = transitionExecutionState(session, safeTargetState, {
      actor: "controller",
      reason: needsBlocked
        ? "Recovery completed into BLOCKED state due to drift, locks, or incomplete transactions."
        : `Recovery completed safely into ${safeTargetState}.`,
      at,
    });
  } else {
    warnings.push(`Session is already in terminal state "${session.state}".`);
  }

  saveExecutionSession(paths.projectRoot, session);

  return {
    ok: !needsBlocked,
    exitCode: needsBlocked ? EXIT_CODES.BLOCKED : EXIT_CODES.OK,
    status: needsBlocked ? "BLOCKED" : "RESUMED",
    code: needsBlocked ? "RECOVERY_REQUIRES_ATTENTION" : "RESUMED",
    session,
    warnings,
    recovery: {
      resumedFromCheckpoint: checkpointId || loadedSession.lastCheckpointId || null,
      safeState: session.state,
      missingFiles,
      gitHeadChanged,
      modifiedFiles,
      staleLocksCleaned: lockCleanup.cleanedCount,
      remainingLocks,
      blockingLocks,
      incompleteTransactions,
      alreadyAppliedPatchesSkipped: alreadyAppliedPatches.length,
      browserEvidenceStatus,
      findings,
      currentWorkspaceSnapshot: currentSnapshot,
    },
    builderContext: buildBuilderContextPackage(session),
    criticContext: buildCriticContextPackage(session),
  };
}

/**
 * Explicitly stop a session in a controlled terminal or blocked state while preserving
 * unfinished issue history and auditable resource summary.
 */
export function stopExecutionSession(
  projectDir,
  {
    targetState = EXECUTION_STATES.PARTIALLY_COMPLETE,
    reason = "Stopped by user/controller request.",
    actor = "controller",
    humanDecision = null,
    at = new Date().toISOString(),
  } = {},
) {
  const { session: current, projectRoot } = loadExecutionSession(projectDir);
  if (isTerminalExecutionState(current.state)) {
    throw new FormforgeError(
      `Session "${current.taskId}" is already in terminal state "${current.state}".`,
      "ALREADY_TERMINAL",
      EXIT_CODES.CHECK_FAILED,
      { state: current.state, taskId: current.taskId },
    );
  }

  const next = transitionExecutionState(current, targetState, {
    actor,
    reason,
    at,
    metadata: humanDecision ? { humanDecision } : null,
  });
  next.stopReason = reason;
  next.nextRecommendedAction = isTerminalExecutionState(targetState)
    ? null
    : "Address blocking reason and run ff handoff resume.";
  if (humanDecision && isPlainObject(humanDecision)) {
    next.humanIntervention = {
      required: false,
      decision: sanitizeNoSecrets(humanDecision),
      at,
    };
  }

  saveExecutionSession(projectRoot, next);
  return {
    session: next,
    resourceReport: summarizeResourceReport(next.budget, { stopReason: reason }),
    issueSummary: summarizeIssueQueue(next.issues),
  };
}

/**
 * Complete a session as CONVERGED only when independent critic verification exists
 * and zero unresolved critical/high-priority or READY_FOR_REVIEW issues remain.
 */
export function completeExecutionSession(
  projectDir,
  { actor = "critic", note = "Verified converged.", at = new Date().toISOString() } = {},
) {
  const { session: current, projectRoot } = loadExecutionSession(projectDir);
  if (actor !== "critic") {
    throw new FormforgeError(
      `Only actor "critic" can declare a session CONVERGED (received "${String(actor)}"). Independent critic verification is required.`,
      "ROLE_VIOLATION_SELF_CERTIFICATION",
      EXIT_CODES.CHECK_FAILED,
      { actor, state: current.state },
    );
  }

  const summary = summarizeIssueQueue(current.issues);
  if (summary.unresolvedCriticalCount > 0 || summary.unresolvedHighPriorityCount > 0) {
    throw new FormforgeError(
      `Cannot mark session CONVERGED with ${summary.unresolvedHighPriorityCount} unresolved high-priority issue(s) (${summary.unresolvedCriticalCount} critical).`,
      "UNRESOLVED_HIGH_PRIORITY_ISSUES",
      EXIT_CODES.CHECK_FAILED,
      summary,
    );
  }
  if (summary.readyForReviewCount > 0) {
    throw new FormforgeError(
      `Cannot mark session CONVERGED with ${summary.readyForReviewCount} issue(s) awaiting independent critic review (READY_FOR_REVIEW).`,
      "UNVERIFIED_ISSUES_PENDING",
      EXIT_CODES.CHECK_FAILED,
      summary,
    );
  }

  const next = transitionExecutionState(current, EXECUTION_STATES.CONVERGED, {
    actor,
    reason: note,
    at,
  });
  next.stopReason = note;
  next.nextRecommendedAction = "Run ff handoff seal to persist a tamper-evident completion receipt.";
  saveExecutionSession(projectRoot, next);
  return {
    session: next,
    resourceReport: summarizeResourceReport(next.budget, { stopReason: note }),
    issueSummary: summary,
  };
}

/**
 * Write a tamper-evident SHA-256 seal receipt for a terminal session.
 */
export function sealExecutionSession(projectDir, { at = new Date().toISOString(), allowReseal = false } = {}) {
  const paths = getHandoffPaths(projectDir);
  const { session } = loadExecutionSession(paths.projectRoot);
  if (session.sealed === true && !allowReseal) {
    throw new FormforgeError(
      `Session "${session.taskId}" is already sealed at ${session.sealPath || paths.sealPath}. Refusing to overwrite an existing completion seal.`,
      "SESSION_ALREADY_SEALED",
      EXIT_CODES.CHECK_FAILED,
      { taskId: session.taskId, sealPath: session.sealPath || paths.sealPath },
    );
  }
  if (!isTerminalExecutionState(session.state)) {
    throw new FormforgeError(
      `Cannot seal non-terminal session in state "${session.state}". Transition to a terminal state first.`,
      "SESSION_NOT_TERMINAL",
      EXIT_CODES.CHECK_FAILED,
      { state: session.state },
    );
  }

  const resourceReport = summarizeResourceReport(session.budget, { stopReason: session.stopReason });
  const issueSummary = summarizeIssueQueue(session.issues);
  const canonicalPayload = {
    schemaVersion: HANDOFF_STATE_SCHEMA_VERSION,
    taskId: session.taskId,
    runId: session.runId,
    state: session.state,
    executionMode: session.executionMode,
    workflowMode: session.workflowMode,
    stopReason: session.stopReason,
    issueSummary,
    resourceReport,
    appliedPatchesCount: (session.appliedPatches || []).length,
    sealedAt: at,
  };
  const digest = hashBufferSha256(JSON.stringify(canonicalPayload));
  const seal = { ...canonicalPayload, sealSha256: digest };

  writeJsonAtomic(paths.sealPath, seal, { projectDir: paths.projectRoot });
  const updated = {
    ...session,
    sealed: true,
    sealPath: paths.sealPath,
    updatedAt: at,
  };
  saveExecutionSession(paths.projectRoot, updated);

  return { seal, sealPath: paths.sealPath, session: updated };
}
