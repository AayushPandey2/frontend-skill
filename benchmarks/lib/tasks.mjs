/**
 * Benchmark task registry loading, schema validation, filtering, and config hashing.
 * Zero third-party dependencies (Node.js >=18.18.0 built-ins + Formforge core/*).
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { hashBufferSha256, readJson } from "../../skills/formforge/scripts/lib/core/io.mjs";
import { validateWithSchema } from "../../skills/formforge/scripts/lib/core/schema.mjs";
import { badArgs } from "../../skills/formforge/scripts/lib/core/errors.mjs";

const LIB_DIR = path.dirname(fileURLToPath(import.meta.url));
export const BENCHMARKS_ROOT = path.resolve(LIB_DIR, "..");
export const REPO_ROOT = path.resolve(BENCHMARKS_ROOT, "..");
export const TASK_REGISTRY_PATH = path.join(BENCHMARKS_ROOT, "tasks/registry.json");
export const TASK_SCHEMA_PATH = path.join(BENCHMARKS_ROOT, "schemas/benchmark-task.schema.json");
export const RUN_SCHEMA_PATH = path.join(BENCHMARKS_ROOT, "schemas/benchmark-run.schema.json");

export const BENCHMARK_CATEGORIES = Object.freeze([
  "marketing",
  "editorial",
  "commerce",
  "dashboard",
  "creative",
  "multi-page",
]);

let cachedTaskSchema = null;
let cachedRunSchema = null;

export function loadTaskSchema() {
  if (!cachedTaskSchema) {
    cachedTaskSchema = readJson(TASK_SCHEMA_PATH);
  }
  return cachedTaskSchema;
}

export function loadRunSchema() {
  if (!cachedRunSchema) {
    cachedRunSchema = readJson(RUN_SCHEMA_PATH);
  }
  return cachedRunSchema;
}

export function validateTaskDefinition(task) {
  return validateWithSchema(loadTaskSchema(), task);
}

export function validateRunManifest(manifest) {
  return validateWithSchema(loadRunSchema(), manifest);
}

export function loadTaskRegistry({ registryPath = TASK_REGISTRY_PATH } = {}) {
  const reg = readJson(registryPath);
  if (!reg || !Array.isArray(reg.tasks)) {
    throw badArgs(`Invalid benchmark task registry at ${registryPath}`);
  }
  const seen = new Set();
  for (const task of reg.tasks) {
    const check = validateTaskDefinition(task);
    if (!check.valid) {
      throw badArgs(
        `Benchmark task "${task?.id || "unknown"}" failed schema validation: ${check.errors.map((e) => `${e.instancePath || "/"} ${e.message}`).join("; ")}`,
        { taskId: task?.id, errors: check.errors },
      );
    }
    if (seen.has(task.id)) {
      throw badArgs(`Duplicate benchmark task ID "${task.id}" in registry`, { taskId: task.id });
    }
    seen.add(task.id);
  }
  return reg;
}

export function listBenchmarkTasks({ category = null, kind = null, fixtureOnly = false } = {}) {
  const reg = loadTaskRegistry();
  if (category && !BENCHMARK_CATEGORIES.includes(category)) {
    throw badArgs(`Unknown benchmark category "${category}". Expected: ${BENCHMARK_CATEGORIES.join(", ")}`, { category });
  }
  if (kind && !["controlled-fixture", "open-ended-brief"].includes(kind)) {
    throw badArgs(`Unknown task kind "${kind}". Expected controlled-fixture or open-ended-brief`, { kind });
  }
  return reg.tasks.filter((t) => {
    if (category && t.category !== category) return false;
    if (kind && t.kind !== kind) return false;
    if (fixtureOnly && !t.fixturePath) return false;
    return true;
  });
}

export function getBenchmarkTask(taskId) {
  if (typeof taskId !== "string" || !taskId.trim()) {
    throw badArgs("getBenchmarkTask requires a non-empty taskId");
  }
  const reg = loadTaskRegistry();
  const found = reg.tasks.find((t) => t.id === taskId.trim());
  if (!found) {
    throw badArgs(`Benchmark task "${taskId}" not found in registry.`, {
      taskId,
      availableCount: reg.tasks.length,
    });
  }
  return found;
}

export function hashTaskConfig(payload) {
  const canonical = JSON.stringify(payload);
  return hashBufferSha256(canonical);
}
