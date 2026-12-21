/**
 * Isolated, resumable benchmark suite runner and historical run comparator
 * for Formforge v6.0.0-beta.1.
 */
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { readJson, writeJsonAtomic } from "../../skills/formforge/scripts/lib/core/io.mjs";
import { CLI_VERSION } from "../../skills/formforge/scripts/ff.mjs";
import { EXIT_CODES, FormforgeError, badArgs } from "../../skills/formforge/scripts/lib/core/errors.mjs";
import { isPathInside } from "../../skills/formforge/scripts/lib/core/paths.mjs";
import {
  REPO_ROOT,
  getBenchmarkTask,
  hashTaskConfig,
  listBenchmarkTasks,
  validateRunManifest,
} from "./tasks.mjs";
import { resolveViewports } from "./viewports.mjs";
import {
  collectEnvironmentMetadata,
  getGitCommit,
  prepareIsolatedWorkspace,
} from "./isolation.mjs";
import { EVALUATOR_VERSION, evaluateProjectInBrowser } from "./evaluators.mjs";
import { SCORING_VERSION, scoreTaskEvaluation } from "./scoring.mjs";
import { runRefinementBenchmark } from "./refinement.mjs";
import { runCompetitorComparison } from "./competitors.mjs";

const RUN_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/;

export function validateRunId(id, flagName = "runId") {
  if (typeof id !== "string" || !RUN_ID_RE.test(id) || id.includes("..") || id.includes("/") || id.includes("\\")) {
    throw badArgs(`Invalid ${flagName} "${String(id)}". Must match ${RUN_ID_RE.source} and contain no path traversal or separators.`, {
      flag: flagName,
      received: id,
    });
  }
  return id;
}

export function getBenchmarkRunsRoot(projectDir = REPO_ROOT) {
  return path.join(path.resolve(projectDir), ".formforge/benchmarks/runs");
}

function generateRunId(prefix = "bench") {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  return `${prefix}-${stamp}-${randomBytes(3).toString("hex")}`;
}

function computeSuiteSummary(taskResults = []) {
  const evaluated = taskResults.filter((t) => t.status === "COMPLETED");
  const openEnded = taskResults.filter((t) => t.status === "BRIEF_ONLY_NOT_GENERATED");
  const failed = taskResults.filter((t) => t.status === "FAILED");
  const scores = evaluated.map((t) => t.score?.overallScore).filter((s) => typeof s === "number");
  const meanOverallScore = scores.length > 0
    ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10
    : null;
  return {
    totalPlanned: taskResults.length,
    evaluatedRealBrowser: evaluated.filter((t) => t.executionMode === "REAL_BROWSER").length,
    briefOnlyNotGenerated: openEnded.length,
    failedTasks: failed.length,
    meanOverallScore,
    criticalCapCount: evaluated.filter((t) => t.score?.criticalFailureCapApplied).length,
    totalScreenshots: evaluated.reduce((sum, t) => sum + (t.screenshots?.length || 0), 0),
    visualEvaluationStatus: evaluated.some((t) => t.score?.dimensions?.visualQuality?.status === "EVALUATED")
      ? "PARTIAL_OR_COMPLETE"
      : "UNAVAILABLE",
  };
}

/**
 * Execute a single benchmark task, category, or full suite with isolated workspaces,
 * checkpointed resumability, refinement experiments, and local competitor comparisons.
 */
export async function runBenchmarkSuite({
  taskId = null,
  category = null,
  suite = false,
  fixtureOnly = false,
  viewportPreset = "standard",
  maxTasks = null,
  includeRefinement = false,
  includeCompetitors = false,
  outDir = null,
  runId = null,
  resumeRunId = null,
  projectDir = REPO_ROOT,
  visualEvalReports = [],
} = {}) {
  const { presetName, viewports } = resolveViewports(viewportPreset);
  const runsRoot = getBenchmarkRunsRoot(projectDir);

  let selectedTasks;
  if (taskId) {
    selectedTasks = [getBenchmarkTask(taskId)];
  } else if (category) {
    selectedTasks = listBenchmarkTasks({ category, fixtureOnly });
  } else if (suite) {
    selectedTasks = listBenchmarkTasks({ fixtureOnly });
  } else {
    selectedTasks = listBenchmarkTasks({ fixtureOnly: true });
  }

  if (Number.isInteger(maxTasks) && maxTasks > 0) {
    selectedTasks = selectedTasks.slice(0, maxTasks);
  }

  if (runId !== null && runId !== undefined) validateRunId(runId, "--run-id");
  if (resumeRunId !== null && resumeRunId !== undefined) validateRunId(resumeRunId, "--resume");

  const effectiveRunId = resumeRunId || runId || generateRunId();
  const runDir = outDir ? path.resolve(outDir) : path.join(runsRoot, effectiveRunId);
  if (!outDir && !isPathInside(runsRoot, runDir, { resolveSymlinks: false })) {
    throw badArgs(`Benchmark run directory escapes runs root: ${effectiveRunId}`, {
      runId: effectiveRunId,
      runsRoot,
    });
  }
  const manifestPath = path.join(runDir, "run.json");
  fs.mkdirSync(runDir, { recursive: true });

  const configHash = hashTaskConfig({
    taskIds: selectedTasks.map((t) => t.id),
    viewportPreset: presetName,
    viewports,
    includeRefinement,
    includeCompetitors,
  });

  const existingTasksById = new Map();
  const prevRefinementsByTaskId = new Map();
  const prevCompetitorsByTaskId = new Map();
  if (resumeRunId && fs.existsSync(manifestPath)) {
    let prev;
    try {
      prev = readJson(manifestPath);
    } catch (err) {
      throw new FormforgeError(
        `Corrupted benchmark run manifest at ${manifestPath}: ${err instanceof Error ? err.message : String(err)}. Inspect or remove the corrupt run.json, or start a fresh run with a new --run-id.`,
        "BENCHMARK_MANIFEST_CORRUPT",
        EXIT_CODES.BLOCKED,
        { manifestPath, runId: resumeRunId },
      );
    }
    if (!prev || typeof prev !== "object" || !Array.isArray(prev.tasks)) {
      throw new FormforgeError(
        `Invalid benchmark run manifest structure at ${manifestPath}. Inspect or remove the corrupt run.json, or start a fresh run with a new --run-id.`,
        "BENCHMARK_MANIFEST_CORRUPT",
        EXIT_CODES.BLOCKED,
        { manifestPath, runId: resumeRunId },
      );
    }
    const prevEvalVer = prev.evaluatorVersion || "1.0.0";
    const prevScoreVer = prev.scoringVersion || "1.0.0";
    const mismatchReasons = [];
    if (prev.configHash && prev.configHash !== configHash) {
      mismatchReasons.push(`configHash differs (saved ${prev.configHash.slice(0, 12)} vs requested ${configHash.slice(0, 12)})`);
    }
    if (prevEvalVer !== EVALUATOR_VERSION) {
      mismatchReasons.push(`evaluatorVersion differs (${prevEvalVer} vs ${EVALUATOR_VERSION})`);
    }
    if (prevScoreVer !== SCORING_VERSION) {
      mismatchReasons.push(`scoringVersion differs (${prevScoreVer} vs ${SCORING_VERSION})`);
    }
    if (mismatchReasons.length > 0) {
      throw new FormforgeError(
        `Cannot safely resume benchmark run "${resumeRunId}": ${mismatchReasons.join("; ")}. Start a fresh run with a new --run-id.`,
        "BENCHMARK_RESUME_CONFIG_MISMATCH",
        EXIT_CODES.BLOCKED,
        { runId: resumeRunId, mismatchReasons, prevConfigHash: prev.configHash, configHash },
      );
    }
    for (const ref of prev.refinementExperiments || []) {
      if (ref?.taskId) prevRefinementsByTaskId.set(ref.taskId, ref);
    }
    for (const cmp of prev.competitorComparisons || []) {
      if (cmp?.taskId) prevCompetitorsByTaskId.set(cmp.taskId, cmp);
    }
    for (const entry of prev.tasks) {
      if (entry.status === "BRIEF_ONLY_NOT_GENERATED") {
        existingTasksById.set(entry.taskId, entry);
      } else if (entry.status === "COMPLETED") {
        const shotsValid = (entry.screenshots || []).every((s) => !s?.path || fs.existsSync(s.path));
        if (shotsValid) {
          existingTasksById.set(entry.taskId, entry);
        }
      }
    }
  }

  const startedMs = Date.now();
  const taskResults = [];
  const warnings = [];
  const failures = [];
  const refinementExperiments = [];
  const competitorComparisons = [];
  let envMeta = collectEnvironmentMetadata({ verificationTier: "static-only" });

  // Persist initial RUNNING manifest so interrupted runs can resume cleanly
  const saveProgress = (status = "RUNNING") => {
    const execModes = new Set(taskResults.map((t) => t.executionMode).filter(Boolean));
    const overallMode =
      execModes.size === 0
        ? "STATIC_ONLY"
        : execModes.size === 1
          ? [...execModes][0]
          : "MIXED";

    const manifest = {
      schemaVersion: "1.0.0",
      scoringVersion: SCORING_VERSION,
      evaluatorVersion: EVALUATOR_VERSION,
      runId: effectiveRunId,
      timestamp: new Date().toISOString(),
      gitCommit: getGitCommit(),
      formforgeVersion: CLI_VERSION,
      environment: envMeta,
      configHash,
      viewportPreset: presetName,
      viewports,
      executionMode: overallMode === "BRIEF_ONLY" ? "STATIC_ONLY" : overallMode,
      status,
      modelInfo: {
        provider: "UNAVAILABLE",
        model: "UNAVAILABLE",
        note: "Local deterministic controlled fixtures executed without live LLM generation.",
      },
      plannedTaskIds: selectedTasks.map((t) => t.id),
      completedTaskIds: taskResults.filter((t) => t.status === "COMPLETED").map((t) => t.taskId),
      tasks: taskResults,
      refinementExperiments,
      competitorComparisons,
      summary: computeSuiteSummary(taskResults),
      resourceReport: {
        modelInputTokens: "UNAVAILABLE",
        modelOutputTokens: "UNAVAILABLE",
        modelCalls: "UNAVAILABLE",
        wallClockMs: Date.now() - startedMs,
        tasksEvaluated: taskResults.filter((t) => t.status === "COMPLETED").length,
        tasksReusedFromCheckpoint: [...existingTasksById.keys()].length,
        screenshotsCaptured: taskResults.reduce((s, t) => s + (t.screenshots?.length || 0), 0),
      },
      warnings,
      failures,
      updatedAt: new Date().toISOString(),
    };
    const check = validateRunManifest(manifest);
    if (!check.valid) {
      warnings.push(`Run manifest schema warning: ${check.errors[0]?.message || "invalid"}`);
    }
    writeJsonAtomic(manifestPath, manifest);
    return manifest;
  };

  for (const task of selectedTasks) {
    if (existingTasksById.has(task.id)) {
      taskResults.push(existingTasksById.get(task.id));
      if (prevRefinementsByTaskId.has(task.id)) refinementExperiments.push(prevRefinementsByTaskId.get(task.id));
      if (prevCompetitorsByTaskId.has(task.id)) competitorComparisons.push(prevCompetitorsByTaskId.get(task.id));
      continue;
    }

    if (!task.fixturePath) {
      taskResults.push({
        taskId: task.id,
        category: task.category,
        kind: task.kind,
        title: task.title,
        status: "BRIEF_ONLY_NOT_GENERATED",
        executionMode: "STATIC_ONLY",
        reason: "Open-ended brief has no pre-built fixture; supply generated output via `benchmark evaluate <project> --task <id>`.",
        score: null,
        screenshots: [],
      });
      saveProgress("RUNNING");
      continue;
    }

    const srcFixture = path.join(REPO_ROOT, task.fixturePath);
    const taskOutDir = path.join(runDir, "tasks", task.id);
    try {
      const wsDir = prepareIsolatedWorkspace({ sourceDir: srcFixture, runDir: taskOutDir, label: task.id });
      const evalRes = await evaluateProjectInBrowser({
        projectDir: wsDir,
        task,
        viewports,
        outDir: taskOutDir,
        visualEvalReports,
      });
      envMeta = evalRes.environment || envMeta;
      const score = scoreTaskEvaluation(evalRes);

      const entry = {
        taskId: task.id,
        category: task.category,
        kind: task.kind,
        title: task.title,
        status: "COMPLETED",
        executionMode: evalRes.executionMode,
        verificationTier: evalRes.verificationTier,
        ok: evalRes.ok,
        score,
        routeReport: evalRes.routeReport,
        functionalReport: evalRes.functionalReport,
        responsiveReport: evalRes.responsiveReport,
        accessibilityReport: {
          ...evalRes.accessibilityReport,
          issuesCount: evalRes.accessibilityReport?.issues?.length || 0,
        },
        performanceReport: evalRes.performanceReport,
        briefReport: evalRes.briefReport,
        visualReport: evalRes.visualReport,
        screenshots: evalRes.screenshots,
        contactSheetPath: evalRes.contactSheetPath,
      };
      taskResults.push(entry);
      writeJsonAtomic(path.join(taskOutDir, "result.json"), entry);

      // Run optional refinement experiment if task defines initial variant
      if (includeRefinement && task.variants?.initial) {
        const refRes = await runRefinementBenchmark({
          task,
          initialDir: path.join(REPO_ROOT, task.variants.initial),
          regressedDir: task.variants?.regressed ? path.join(REPO_ROOT, task.variants.regressed) : null,
          outDir: path.join(taskOutDir, "refinement"),
          viewports,
        });
        refinementExperiments.push(refRes);
      }

      // Run optional competitor comparison if task defines baseline variant
      if (includeCompetitors && task.variants?.baseline) {
        const cmpRes = await runCompetitorComparison({
          task,
          track: "equal-budget",
          formforgeDir: srcFixture,
          baselineDir: path.join(REPO_ROOT, task.variants.baseline),
          outDir: path.join(taskOutDir, "competitors"),
          viewports,
        });
        competitorComparisons.push(cmpRes);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      failures.push({ taskId: task.id, message: msg });
      taskResults.push({
        taskId: task.id,
        category: task.category,
        kind: task.kind,
        title: task.title,
        status: "FAILED",
        executionMode: "STATIC_ONLY",
        error: msg,
        score: null,
        screenshots: [],
      });
    }
    saveProgress("RUNNING");
  }

  const finalStatus = failures.length > 0 && taskResults.every((t) => t.status === "FAILED")
    ? "FAILED"
    : "COMPLETED";
  const manifest = saveProgress(finalStatus);
  return { runId: effectiveRunId, runDir, manifestPath, manifest };
}

/**
 * Evaluate an existing user/agent-generated project directory against a benchmark task
 * inside an isolated copy (original project directory is NEVER mutated).
 */
export async function evaluateExistingProject({
  projectDir,
  taskId,
  viewportPreset = "standard",
  outDir = null,
  visualEvalReports = [],
}) {
  const absProject = path.resolve(projectDir);
  if (!fs.existsSync(absProject) || !fs.statSync(absProject).isDirectory()) {
    throw badArgs(`Project directory does not exist: ${absProject}`);
  }
  const task = taskId ? getBenchmarkTask(taskId) : {
    id: "custom-project",
    category: "marketing",
    kind: "open-ended-brief",
    title: path.basename(absProject),
    designBrief: "Ad-hoc evaluation of existing generated website.",
    targetAudience: "General web users",
    requiredRoutes: ["/"],
    requiredComponents: ["main"],
    requiredInteractions: [],
    contentRequirements: [],
    designConstraints: [],
    responsiveExpectations: ["No horizontal overflow"],
    accessibilityExpectations: ["WCAG 2.2 AA"],
    functionalAcceptanceCriteria: ["Page renders cleanly"],
    visualEvaluationCriteria: ["Coherent visual hierarchy"],
    complexity: "standard",
    expectedArtifacts: ["screenshots", "contact-sheet", "visual-eval-packet"],
  };

  const { presetName, viewports } = resolveViewports(viewportPreset);
  const runId = generateRunId("eval");
  const runDir = outDir ? path.resolve(outDir) : path.join(getBenchmarkRunsRoot(REPO_ROOT), runId);
  fs.mkdirSync(runDir, { recursive: true });

  const wsDir = prepareIsolatedWorkspace({ sourceDir: absProject, runDir, label: task.id });
  const evalRes = await evaluateProjectInBrowser({
    projectDir: wsDir,
    task,
    viewports,
    outDir: path.join(runDir, "tasks", task.id),
    visualEvalReports,
  });
  const score = scoreTaskEvaluation(evalRes);

  const manifest = {
    schemaVersion: "1.0.0",
    scoringVersion: SCORING_VERSION,
    evaluatorVersion: EVALUATOR_VERSION,
    runId,
    timestamp: new Date().toISOString(),
    gitCommit: getGitCommit(),
    formforgeVersion: CLI_VERSION,
    environment: evalRes.environment,
    configHash: hashTaskConfig({ projectDir: absProject, taskId: task.id, viewports }),
    viewportPreset: presetName,
    viewports,
    executionMode: evalRes.executionMode,
    status: "COMPLETED",
    tasks: [
      {
        taskId: task.id,
        category: task.category,
        kind: task.kind,
        title: task.title,
        status: "COMPLETED",
        executionMode: evalRes.executionMode,
        verificationTier: evalRes.verificationTier,
        ok: evalRes.ok,
        score,
        routeReport: evalRes.routeReport,
        functionalReport: evalRes.functionalReport,
        responsiveReport: evalRes.responsiveReport,
        accessibilityReport: evalRes.accessibilityReport,
        performanceReport: evalRes.performanceReport,
        briefReport: evalRes.briefReport,
        visualReport: evalRes.visualReport,
        screenshots: evalRes.screenshots,
        contactSheetPath: evalRes.contactSheetPath,
      },
    ],
    refinementExperiments: [],
    competitorComparisons: [],
    summary: computeSuiteSummary([{ status: "COMPLETED", executionMode: evalRes.executionMode, score, screenshots: evalRes.screenshots }]),
    resourceReport: {
      modelInputTokens: "UNAVAILABLE",
      modelOutputTokens: "UNAVAILABLE",
      modelCalls: "UNAVAILABLE",
      screenshotsCaptured: evalRes.screenshots?.length || 0,
    },
    warnings: [],
    failures: [],
  };

  const manifestPath = path.join(runDir, "run.json");
  writeJsonAtomic(manifestPath, manifest);
  return { runId, runDir, manifestPath, manifest };
}

/**
 * Resolve a run ID or direct path to its `run.json` manifest.
 */
export function loadBenchmarkRun(runIdOrPath, { projectDir = REPO_ROOT } = {}) {
  const directCandidates = [
    path.resolve(runIdOrPath),
    path.join(path.resolve(runIdOrPath), "run.json"),
  ];
  for (const cand of directCandidates) {
    if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
      return { manifestPath: cand, runDir: path.dirname(cand), manifest: readJson(cand) };
    }
  }
  validateRunId(runIdOrPath, "runId");
  const runsRoot = getBenchmarkRunsRoot(projectDir);
  const namedCand = path.join(runsRoot, runIdOrPath, "run.json");
  if (isPathInside(runsRoot, namedCand, { resolveSymlinks: false }) && fs.existsSync(namedCand) && fs.statSync(namedCand).isFile()) {
    return { manifestPath: namedCand, runDir: path.dirname(namedCand), manifest: readJson(namedCand) };
  }
  throw badArgs(`Benchmark run "${runIdOrPath}" not found.`, { runIdOrPath });
}

/**
 * Compare two benchmark runs and compute per-task / per-dimension deltas,
 * flagging scoring, evaluator, or viewport compatibility mismatches explicitly.
 */
export function compareRuns(runARef, runBRef, { projectDir = REPO_ROOT } = {}) {
  const a = loadBenchmarkRun(runARef, { projectDir });
  const b = loadBenchmarkRun(runBRef, { projectDir });
  const mapA = new Map((a.manifest.tasks || []).map((t) => [t.taskId, t]));
  const mapB = new Map((b.manifest.tasks || []).map((t) => [t.taskId, t]));
  const allIds = [...new Set([...mapA.keys(), ...mapB.keys()])].sort();

  const scoringVersionA = a.manifest.scoringVersion || "1.0.0";
  const scoringVersionB = b.manifest.scoringVersion || "1.0.0";
  const evaluatorVersionA = a.manifest.evaluatorVersion || "1.0.0";
  const evaluatorVersionB = b.manifest.evaluatorVersion || "1.0.0";
  const viewportPresetA = a.manifest.viewportPreset || null;
  const viewportPresetB = b.manifest.viewportPreset || null;

  const scoringVersionMatch = scoringVersionA === scoringVersionB;
  const evaluatorVersionMatch = evaluatorVersionA === evaluatorVersionB;
  const viewportPresetMatch = viewportPresetA === viewportPresetB;
  const compatWarnings = [];
  if (!scoringVersionMatch) {
    compatWarnings.push(`Scoring version differs (${scoringVersionA} vs ${scoringVersionB}); overall score deltas are not directly equivalent.`);
  }
  if (!evaluatorVersionMatch) {
    compatWarnings.push(`Evaluator version differs (${evaluatorVersionA} vs ${evaluatorVersionB}); telemetry extraction changed (e.g., nested perf fields corrected in 1.1.0), not necessarily website quality.`);
  }
  if (!viewportPresetMatch) {
    compatWarnings.push(`Viewport preset differs (${viewportPresetA} vs ${viewportPresetB}); responsive checks are not strictly equivalent.`);
  }

  const taskDeltas = allIds.map((id) => {
    const ta = mapA.get(id);
    const tb = mapB.get(id);
    const scoreA = ta?.score?.overallScore ?? null;
    const scoreB = tb?.score?.overallScore ?? null;
    const delta = scoreA !== null && scoreB !== null ? Math.round((scoreB - scoreA) * 10) / 10 : null;
    return {
      taskId: id,
      runAScore: scoreA,
      runBScore: scoreB,
      delta,
      runAStatus: ta?.status || "ABSENT",
      runBStatus: tb?.status || "ABSENT",
    };
  });

  const meanA = a.manifest.summary?.meanOverallScore ?? null;
  const meanB = b.manifest.summary?.meanOverallScore ?? null;
  return {
    runA: {
      runId: a.manifest.runId,
      formforgeVersion: a.manifest.formforgeVersion,
      scoringVersion: scoringVersionA,
      evaluatorVersion: evaluatorVersionA,
      viewportPreset: viewportPresetA,
      meanOverallScore: meanA,
    },
    runB: {
      runId: b.manifest.runId,
      formforgeVersion: b.manifest.formforgeVersion,
      scoringVersion: scoringVersionB,
      evaluatorVersion: evaluatorVersionB,
      viewportPreset: viewportPresetB,
      meanOverallScore: meanB,
    },
    compatibility: {
      compatible: scoringVersionMatch && evaluatorVersionMatch && viewportPresetMatch,
      scoringVersionMatch,
      evaluatorVersionMatch,
      viewportPresetMatch,
      warnings: compatWarnings,
    },
    meanDelta: meanA !== null && meanB !== null ? Math.round((meanB - meanA) * 10) / 10 : null,
    taskDeltas,
  };
}
