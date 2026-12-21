/**
 * Benchmark CLI dispatcher (`node scripts/formforge.mjs benchmark ...` & `tools/benchmark.mjs`).
 * Emits validated Envelope v1.1.0 JSON by default (`--json=false` for human output).
 */
import fs from "node:fs";
import path from "node:path";
import { parseArgs, ArgParseError } from "../../skills/formforge/scripts/lib/core/args.mjs";
import {
  EXIT_CODES,
  buildEnvelope,
  buildErrorEnvelope,
  createTimer,
} from "../../skills/formforge/scripts/lib/core/contract.mjs";
import { FormforgeError, badArgs } from "../../skills/formforge/scripts/lib/core/errors.mjs";
import { readJson } from "../../skills/formforge/scripts/lib/core/io.mjs";
import { REPO_ROOT, listBenchmarkTasks, getBenchmarkTask, BENCHMARK_CATEGORIES } from "./tasks.mjs";
import { listCompetitors } from "./competitors.mjs";
import {
  compareRuns,
  evaluateExistingProject,
  loadBenchmarkRun,
  runBenchmarkSuite,
} from "./runner.mjs";
import { writeBenchmarkReports } from "./reporter.mjs";

function benchmarkSummaryProjector(data) {
  const out = { summary: true };
  for (const key of [
    "subcommand",
    "count",
    "categories",
    "runId",
    "runDir",
    "manifestPath",
    "reportMdPath",
    "reportHtmlPath",
    "executionMode",
    "status",
    "summary",
    "refinementCount",
    "competitorComparisonCount",
  ]) {
    if (data[key] !== undefined) out[key] = data[key];
  }
  return out;
}

function emit(envelope, { jsonMode, stdout = process.stdout, stderr = process.stderr, human = null }) {
  if (jsonMode) {
    stdout.write(`${JSON.stringify(envelope)}\n`);
    return envelope.exitCode;
  }
  if (envelope.ok) {
    stdout.write(human ?? `${JSON.stringify(envelope.data, null, 2)}\n`);
  } else {
    const err = envelope.data?.error;
    stderr.write(`[${err?.code || "ERROR"}] ${err?.message || "Benchmark command failed"}\n`);
  }
  return envelope.exitCode;
}

export async function runBenchmarkCommand(argv = [], io = {}) {
  const timer = createTimer();
  const stdout = io.stdout ?? process.stdout;
  const stderr = io.stderr ?? process.stderr;
  let jsonMode = !argv.includes("--json=false");

  try {
    if (!Array.isArray(argv) || argv.length === 0 || argv[0] === "--help") {
      const env = await buildEnvelope({
        command: "benchmark",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        data: {
          usage: "ff benchmark <list|run|evaluate|compare|report|inspect> [options]",
          subcommands: ["list", "run", "evaluate", "compare", "report", "inspect"],
          categories: [...BENCHMARK_CATEGORIES],
        },
      });
      return emit(env, { jsonMode, stdout, stderr, human: `Usage: ${env.data.usage}\n` });
    }

    const [sub, ...rest] = argv;
    // Handle `npm run benchmark -- --quick`
    const normalizedSub = sub === "--quick" ? "run" : sub;
    const normalizedRest = sub === "--quick" ? ["--suite", "--fixture-only", "--viewports", "quick", ...rest] : rest;

    if (normalizedSub === "list") {
      const parsed = parseArgs(normalizedRest, {
        options: {
          category: { type: "string" },
          kind: { type: "string" },
          "fixture-only": { type: "boolean", default: false },
          competitors: { type: "boolean", default: false },
          json: { type: "boolean", default: true },
        },
        positionals: { min: 0, max: 0 },
      });
      jsonMode = Boolean(parsed.options.json);
      const tasks = listBenchmarkTasks({
        category: parsed.options.category || null,
        kind: parsed.options.kind || null,
        fixtureOnly: Boolean(parsed.options["fixture-only"]),
      });
      const data = {
        subcommand: "list",
        count: tasks.length,
        categories: [...BENCHMARK_CATEGORIES],
        tasks: tasks.map((t) => ({
          id: t.id,
          category: t.category,
          kind: t.kind,
          complexity: t.complexity,
          title: t.title,
          fixturePath: t.fixturePath || null,
          requiredRoutes: t.requiredRoutes,
        })),
        ...(parsed.options.competitors ? { competitors: listCompetitors() } : {}),
      };
      const env = await buildEnvelope({
        command: "benchmark",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        summaryProjector: benchmarkSummaryProjector,
        data,
        projectDir: REPO_ROOT,
      });
      return emit(env, {
        jsonMode,
        stdout,
        stderr,
        human: `${tasks.map((t) => `${t.id.padEnd(28)} ${t.category.padEnd(11)} ${t.kind}`).join("\n")}\n`,
      });
    }

    if (normalizedSub === "run") {
      const parsed = parseArgs(normalizedRest, {
        options: {
          category: { type: "string" },
          suite: { type: "boolean", default: false },
          "fixture-only": { type: "boolean", default: false },
          viewports: { type: "string", default: "standard" },
          "max-tasks": { type: "number", integer: true, minimum: 1, maximum: 100 },
          refinement: { type: "boolean", default: false },
          competitors: { type: "boolean", default: false },
          out: { type: "string" },
          "run-id": { type: "string" },
          resume: { type: "string" },
          json: { type: "boolean", default: true },
        },
        positionals: { min: 0, max: 1, names: ["task-id"] },
      });
      jsonMode = Boolean(parsed.options.json);
      const res = await runBenchmarkSuite({
        taskId: parsed.positionals[0] || null,
        category: parsed.options.category || null,
        suite: Boolean(parsed.options.suite),
        fixtureOnly: Boolean(parsed.options["fixture-only"]),
        viewportPreset: parsed.options.viewports,
        maxTasks: parsed.provided.has("max-tasks") ? parsed.options["max-tasks"] : null,
        includeRefinement: Boolean(parsed.options.refinement),
        includeCompetitors: Boolean(parsed.options.competitors),
        outDir: parsed.options.out || null,
        runId: parsed.options["run-id"] || null,
        resumeRunId: parsed.options.resume || null,
      });
      const reports = writeBenchmarkReports(res.manifest, res.runDir);
      const env = await buildEnvelope({
        command: "benchmark",
        ok: res.manifest.status !== "FAILED",
        exitCode: res.manifest.status === "FAILED" ? EXIT_CODES.CHECK_FAILED : EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        data: {
          subcommand: "run",
          runId: res.runId,
          runDir: res.runDir,
          manifestPath: res.manifestPath,
          reportMdPath: reports.mdPath,
          reportHtmlPath: reports.htmlPath,
          executionMode: res.manifest.executionMode,
          status: res.manifest.status,
          summary: res.manifest.summary,
          refinementCount: res.manifest.refinementExperiments?.length || 0,
          competitorComparisonCount: res.manifest.competitorComparisons?.length || 0,
        },
        projectDir: REPO_ROOT,
      });
      return emit(env, {
        jsonMode,
        stdout,
        stderr,
        human: `Benchmark run ${res.runId} (${res.manifest.status}) — ${res.manifest.summary.evaluatedRealBrowser} evaluated, mean=${res.manifest.summary.meanOverallScore ?? "UNAVAILABLE"}\nReport: ${reports.mdPath}\n`,
      });
    }

    if (normalizedSub === "evaluate") {
      const parsed = parseArgs(normalizedRest, {
        options: {
          task: { type: "string" },
          viewports: { type: "string", default: "standard" },
          out: { type: "string" },
          "visual-report": { type: "string" },
          json: { type: "boolean", default: true },
        },
        positionals: { min: 1, max: 1, names: ["project-dir"] },
      });
      jsonMode = Boolean(parsed.options.json);
      const visualReports = parsed.options["visual-report"]
        ? [readJson(path.resolve(parsed.options["visual-report"]))]
        : [];
      const res = await evaluateExistingProject({
        projectDir: parsed.positionals[0],
        taskId: parsed.options.task || null,
        viewportPreset: parsed.options.viewports,
        outDir: parsed.options.out || null,
        visualEvalReports: visualReports,
      });
      const reports = writeBenchmarkReports(res.manifest, res.runDir);
      const env = await buildEnvelope({
        command: "benchmark",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        data: {
          subcommand: "evaluate",
          runId: res.runId,
          runDir: res.runDir,
          manifestPath: res.manifestPath,
          reportMdPath: reports.mdPath,
          reportHtmlPath: reports.htmlPath,
          executionMode: res.manifest.executionMode,
          summary: res.manifest.summary,
          taskScore: res.manifest.tasks[0]?.score ?? null,
        },
        projectDir: REPO_ROOT,
      });
      return emit(env, { jsonMode, stdout, stderr });
    }

    if (normalizedSub === "compare") {
      const parsed = parseArgs(normalizedRest, {
        options: { json: { type: "boolean", default: true } },
        positionals: { min: 2, max: 2, names: ["run-a", "run-b"] },
      });
      jsonMode = Boolean(parsed.options.json);
      const cmp = compareRuns(parsed.positionals[0], parsed.positionals[1]);
      const env = await buildEnvelope({
        command: "benchmark",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        data: { subcommand: "compare", ...cmp },
        projectDir: REPO_ROOT,
      });
      return emit(env, { jsonMode, stdout, stderr });
    }

    if (normalizedSub === "report") {
      const parsed = parseArgs(normalizedRest, {
        options: { json: { type: "boolean", default: true } },
        positionals: { min: 1, max: 1, names: ["run-id"] },
      });
      jsonMode = Boolean(parsed.options.json);
      const loaded = loadBenchmarkRun(parsed.positionals[0]);
      const reports = writeBenchmarkReports(loaded.manifest, loaded.runDir);
      const env = await buildEnvelope({
        command: "benchmark",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        data: {
          subcommand: "report",
          runId: loaded.manifest.runId,
          reportMdPath: reports.mdPath,
          reportHtmlPath: reports.htmlPath,
          summary: loaded.manifest.summary,
        },
        projectDir: REPO_ROOT,
      });
      return emit(env, {
        jsonMode,
        stdout,
        stderr,
        human: fs.readFileSync(reports.mdPath, "utf8"),
      });
    }

    if (normalizedSub === "inspect") {
      const parsed = parseArgs(normalizedRest, {
        options: { json: { type: "boolean", default: true } },
        positionals: { min: 1, max: 1, names: ["task-or-run"] },
      });
      jsonMode = Boolean(parsed.options.json);
      let data;
      try {
        const task = getBenchmarkTask(parsed.positionals[0]);
        data = { subcommand: "inspect", type: "task", task };
      } catch {
        const loaded = loadBenchmarkRun(parsed.positionals[0]);
        data = { subcommand: "inspect", type: "run", manifestPath: loaded.manifestPath, summary: loaded.manifest.summary, tasks: (loaded.manifest.tasks || []).map((t) => ({ taskId: t.taskId, status: t.status, score: t.score?.overallScore ?? null })) };
      }
      const env = await buildEnvelope({
        command: "benchmark",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        summaryProjector: benchmarkSummaryProjector,
        data,
        projectDir: REPO_ROOT,
      });
      return emit(env, { jsonMode, stdout, stderr });
    }

    throw badArgs(`Unknown benchmark subcommand "${normalizedSub}". Expected list, run, evaluate, compare, report, or inspect.`);
  } catch (err) {
    const code = err instanceof ArgParseError
      ? err.code
      : err instanceof FormforgeError
        ? err.code
        : "INTERNAL_ERROR";
    const exitCode = err instanceof ArgParseError
      ? EXIT_CODES.BAD_ARGS
      : err instanceof FormforgeError
        ? err.exitCode
        : EXIT_CODES.INTERNAL_ERROR;
    const env = buildErrorEnvelope({
      command: "benchmark",
      code,
      message: err instanceof Error ? err.message : String(err),
      exitCode,
      durationMs: timer.elapsedMs(),
      details: err?.details || {},
    });
    return emit(env, { jsonMode, stdout, stderr });
  }
}
