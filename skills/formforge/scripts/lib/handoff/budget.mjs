/**
 * Resource-aware budget allocation, stage reservation, hard-limit enforcement,
 * and honest unavailable-metric reporting for Formforge v6.0.0-alpha.7.
 *
 * - Zero third-party dependencies (Node.js >=18.18.0 built-ins + lib/core/* only).
 * - Never fabricates token or model-call usage; unmeasured dimensions remain null ("UNAVAILABLE").
 */
import path from "node:path";
import { EXIT_CODES, FormforgeError, badArgs } from "../core/errors.mjs";
import { readJson } from "../core/io.mjs";
import { POLICY_ROOT } from "../core/paths.mjs";

export const BUDGET_DIMENSIONS = Object.freeze([
  "modelInputTokens",
  "modelOutputTokens",
  "modelCalls",
  "browserInspections",
  "screenshots",
  "refinementCycles",
  "wallClockMs",
  "toolCalls",
]);

export const PROVIDER_TOKEN_DIMENSIONS = Object.freeze([
  "modelInputTokens",
  "modelOutputTokens",
  "modelCalls",
]);

export const HARNESS_MEASURABLE_DIMENSIONS = Object.freeze([
  "browserInspections",
  "screenshots",
  "refinementCycles",
  "wallClockMs",
  "toolCalls",
]);

export const BUDGET_STAGES = Object.freeze([
  "initialImplementation",
  "independentInspection",
  "criticalCorrections",
  "finalVerification",
]);

export const ACTIVITY_COUNTERS = Object.freeze([
  "builderCycles",
  "criticInspections",
  "browserExperiments",
  "acceptedPatches",
  "rejectedPatches",
]);

const DIMENSION_SET = new Set(BUDGET_DIMENSIONS);
const PROVIDER_DIMENSION_SET = new Set(PROVIDER_TOKEN_DIMENSIONS);
const STAGE_SET = new Set(BUDGET_STAGES);
const COUNTER_SET = new Set(ACTIVITY_COUNTERS);

const DEFAULT_STAGE_RESERVATIONS = Object.freeze({
  initialImplementation: 0.3,
  independentInspection: 0.25,
  criticalCorrections: 0.3,
  finalVerification: 0.15,
});

const FALLBACK_PROFILES = Object.freeze({
  "small-edit": {
    modelInputTokens: null,
    modelOutputTokens: null,
    modelCalls: null,
    browserInspections: 4,
    screenshots: 8,
    refinementCycles: 3,
    wallClockMs: 180000,
    toolCalls: 40,
  },
  "standard-site": {
    modelInputTokens: null,
    modelOutputTokens: null,
    modelCalls: null,
    browserInspections: 12,
    screenshots: 24,
    refinementCycles: 8,
    wallClockMs: 600000,
    toolCalls: 120,
  },
  "multi-page-app": {
    modelInputTokens: null,
    modelOutputTokens: null,
    modelCalls: null,
    browserInspections: 24,
    screenshots: 48,
    refinementCycles: 14,
    wallClockMs: 1200000,
    toolCalls: 240,
  },
  "complex-redesign": {
    modelInputTokens: null,
    modelOutputTokens: null,
    modelCalls: null,
    browserInspections: 30,
    screenshots: 60,
    refinementCycles: 16,
    wallClockMs: 1500000,
    toolCalls: 300,
  },
});

const SMALL_SCOPE_SET = new Set(["small-edit", "bugfix", "polish", "audit"]);

function loadAdaptivePolicy() {
  try {
    const qg = readJson(path.join(POLICY_ROOT, "quality-gates.json"));
    if (qg && typeof qg === "object" && qg.adaptiveExecution) {
      return qg.adaptiveExecution;
    }
  } catch {
    // Fall back to embedded defaults
  }
  return null;
}

function isNonNegativeFinite(v) {
  return typeof v === "number" && Number.isFinite(v) && v >= 0;
}

function buildStageReservesForDimension(limit, ratios) {
  if (limit === null || limit === undefined) {
    return {
      initialImplementation: null,
      independentInspection: null,
      criticalCorrections: null,
      finalVerification: null,
    };
  }
  const out = {};
  let allocated = 0;
  for (let i = 0; i < BUDGET_STAGES.length; i += 1) {
    const stage = BUDGET_STAGES[i];
    if (i === BUDGET_STAGES.length - 1) {
      out[stage] = Math.max(0, limit - allocated);
    } else {
      const share = Math.floor(limit * (ratios[stage] ?? DEFAULT_STAGE_RESERVATIONS[stage]));
      out[stage] = share;
      allocated += share;
    }
  }
  return out;
}

/**
 * Determine whether a task should use the full two-agent adaptive workflow
 * or the lightweight direct-focused path.
 */
export function selectWorkflowMode({ budgetProfile = null, scope = null, forceTwoAgent = false } = {}) {
  if (forceTwoAgent) {
    return { workflowMode: "two-agent-adaptive", twoAgentRecommended: true, reason: "Explicitly forced two-agent mode." };
  }
  if (budgetProfile && SMALL_SCOPE_SET.has(budgetProfile)) {
    return {
      workflowMode: "direct-focused",
      twoAgentRecommended: false,
      reason: `Task budgetProfile "${budgetProfile}" fits direct implementation and focused verification.`,
    };
  }
  if (scope && SMALL_SCOPE_SET.has(scope)) {
    return {
      workflowMode: "direct-focused",
      twoAgentRecommended: false,
      reason: `Task scope "${scope}" fits direct implementation and focused verification.`,
    };
  }
  return {
    workflowMode: "two-agent-adaptive",
    twoAgentRecommended: true,
    reason: `Task scope "${scope || budgetProfile || "standard-site"}" warrants independent builder/critic execution.`,
  };
}

/**
 * Allocate a resource budget tailored to task scope and profile.
 * Unmeasurable provider dimensions default to `null` ("UNAVAILABLE"), never `0`.
 *
 * @param {{
 *   budgetProfile?: string,
 *   scope?: string | null,
 *   overrides?: { limits?: Record<string, number | null>, initialUsage?: Record<string, number | null>, stageRatios?: Record<string, number> } | null,
 *   forceTwoAgent?: boolean,
 * }} [options]
 */
export function allocateBudget({
  budgetProfile = "standard-site",
  scope = null,
  overrides = null,
  forceTwoAgent = false,
} = {}) {
  const adaptive = loadAdaptivePolicy();
  const profileMap = adaptive?.budgets || FALLBACK_PROFILES;
  const resolvedProfile = Object.prototype.hasOwnProperty.call(profileMap, budgetProfile)
    ? budgetProfile
    : "standard-site";
  const baseLimits = profileMap[resolvedProfile] || FALLBACK_PROFILES["standard-site"];
  const ratios = { ...DEFAULT_STAGE_RESERVATIONS, ...(adaptive?.stageReservations || {}), ...(overrides?.stageRatios || {}) };
  let ratioSum = 0;
  for (const stage of BUDGET_STAGES) {
    const val = ratios[stage];
    if (typeof val !== "number" || !Number.isFinite(val) || val < 0 || val > 1) {
      throw badArgs(`Stage reservation ratio for "${stage}" must be a finite number between 0 and 1`, {
        stage,
        value: val,
      });
    }
    ratioSum += val;
  }
  if (ratioSum > 1.0001) {
    throw badArgs(`Stage reservation ratios must sum to <= 1.0 (received ${Math.round(ratioSum * 10000) / 10000})`, {
      stageRatios: ratios,
      ratioSum,
    });
  }

  const limits = {};
  const measured = {};
  const availability = {};
  const stageAllocations = {};

  for (const dim of BUDGET_DIMENSIONS) {
    let limit = baseLimits[dim] ?? null;
    if (overrides?.limits && Object.prototype.hasOwnProperty.call(overrides.limits, dim)) {
      const ov = overrides.limits[dim];
      if (ov !== null && !isNonNegativeFinite(ov)) {
        throw badArgs(`Budget limit for "${dim}" must be a non-negative finite number or null`, { dim, value: ov });
      }
      limit = ov;
    }
    limits[dim] = limit;

    if (overrides?.initialUsage && Object.prototype.hasOwnProperty.call(overrides.initialUsage, dim)) {
      const initVal = overrides.initialUsage[dim];
      if (initVal !== null && !isNonNegativeFinite(initVal)) {
        throw badArgs(`Initial usage for "${dim}" must be a non-negative finite number or null`, { dim, value: initVal });
      }
      measured[dim] = initVal;
      availability[dim] = initVal === null ? "UNAVAILABLE" : "MEASURED";
    } else if (PROVIDER_DIMENSION_SET.has(dim)) {
      measured[dim] = null;
      availability[dim] = "UNAVAILABLE";
    } else {
      measured[dim] = 0;
      availability[dim] = "MEASURED";
    }

    stageAllocations[dim] = buildStageReservesForDimension(limit, ratios);
  }

  const stageUsed = {};
  for (const stage of BUDGET_STAGES) {
    stageUsed[stage] = {};
    for (const dim of BUDGET_DIMENSIONS) {
      stageUsed[stage][dim] = PROVIDER_DIMENSION_SET.has(dim) ? null : 0;
    }
  }

  const workflow = selectWorkflowMode({ budgetProfile: resolvedProfile, scope, forceTwoAgent });

  return {
    profile: resolvedProfile,
    scope: scope || null,
    workflowMode: workflow.workflowMode,
    twoAgentRecommended: workflow.twoAgentRecommended,
    workflowReason: workflow.reason,
    hardLimits: limits,
    measured,
    availability,
    stageAllocations,
    stageUsed,
    counters: {
      builderCycles: 0,
      criticInspections: 0,
      browserExperiments: 0,
      acceptedPatches: 0,
      rejectedPatches: 0,
    },
    reallocations: [],
  };
}

/**
 * Reallocate unused reserved budget between stages for a specific dimension
 * without ever exceeding the configured hard limit.
 */
export function reallocateStageBudget(
  budget,
  { fromStage, toStage, dimension, amount, reason = null, at = new Date().toISOString() } = {},
) {
  if (!budget || typeof budget !== "object") {
    throw badArgs("reallocateStageBudget requires a budget object");
  }
  if (!STAGE_SET.has(fromStage) || !STAGE_SET.has(toStage)) {
    throw badArgs(`Invalid stage name. Expected one of: ${BUDGET_STAGES.join(", ")}`, { fromStage, toStage });
  }
  if (fromStage === toStage) {
    throw badArgs("fromStage and toStage must differ", { fromStage, toStage });
  }
  if (!DIMENSION_SET.has(dimension)) {
    throw badArgs(`Unknown budget dimension "${String(dimension)}"`, { dimension });
  }
  if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) {
    throw badArgs("Reallocation amount must be a positive finite number", { amount });
  }

  const hardLimit = budget.hardLimits?.[dimension];
  if (hardLimit === null || hardLimit === undefined) {
    throw new FormforgeError(
      `Cannot reallocate stage budget for unconfigured dimension "${dimension}".`,
      "BUDGET_DIMENSION_UNCONFIGURED",
      EXIT_CODES.CHECK_FAILED,
      { dimension },
    );
  }

  const fromAlloc = Number(budget.stageAllocations?.[dimension]?.[fromStage] ?? 0);
  const fromUsed = Number(budget.stageUsed?.[fromStage]?.[dimension] ?? 0);
  const unused = Math.max(0, fromAlloc - fromUsed);
  if (amount > unused) {
    throw new FormforgeError(
      `Insufficient unused reserve in "${fromStage}" for "${dimension}" (requested ${amount}, available ${unused}).`,
      "BUDGET_REALLOCATION_EXCEEDS_RESERVE",
      EXIT_CODES.CHECK_FAILED,
      { fromStage, toStage, dimension, requested: amount, available: unused },
    );
  }

  const nextDimAllocs = {
    ...budget.stageAllocations[dimension],
    [fromStage]: fromAlloc - amount,
    [toStage]: Number(budget.stageAllocations[dimension][toStage] ?? 0) + amount,
  };

  const totalAllocated = BUDGET_STAGES.reduce((sum, st) => sum + Number(nextDimAllocs[st] ?? 0), 0);
  if (totalAllocated > hardLimit) {
    throw new FormforgeError(
      `Reallocation would exceed hard limit for "${dimension}" (${totalAllocated} > ${hardLimit}).`,
      "HARD_BUDGET_EXCEEDED",
      EXIT_CODES.CHECK_FAILED,
      { dimension, totalAllocated, hardLimit },
    );
  }

  return {
    ...budget,
    stageAllocations: {
      ...budget.stageAllocations,
      [dimension]: nextDimAllocs,
    },
    reallocations: [
      ...(Array.isArray(budget.reallocations) ? budget.reallocations : []),
      { fromStage, toStage, dimension, amount, reason, at },
    ],
  };
}

/**
 * Evaluate hard-budget limits and compute remaining budget where measurable.
 * Missing/unavailable measurements are reported with `status: "UNAVAILABLE"`, never `0`.
 */
export function checkBudgetStatus(budget) {
  const breachedDimensions = [];
  const remaining = {};
  const hardLimits = budget?.hardLimits || {};
  const measured = budget?.measured || {};
  const availability = budget?.availability || {};

  for (const dim of BUDGET_DIMENSIONS) {
    const limit = hardLimits[dim] ?? null;
    const used = measured[dim] ?? null;
    const isAvailable = used !== null && typeof used === "number" && Number.isFinite(used);

    if (isAvailable && limit !== null && used >= limit) {
      breachedDimensions.push(dim);
    }

    if (limit === null) {
      remaining[dim] = { value: null, status: isAvailable ? "UNBOUNDED" : "UNAVAILABLE" };
    } else if (!isAvailable) {
      remaining[dim] = { value: null, status: "UNAVAILABLE" };
    } else {
      remaining[dim] = {
        value: Math.max(0, limit - used),
        status: availability[dim] === "UNAVAILABLE" ? "UNAVAILABLE" : "MEASURED",
      };
    }
  }

  return {
    exhausted: breachedDimensions.length > 0,
    breachedDimensions,
    remaining,
  };
}

/**
 * Record measured resource consumption and activity counters onto a budget copy.
 * Strictly refuses negative numbers and unknown dimensions.
 * If `enforceHardLimit: true`, throws `BUDGET_EXHAUSTED` before exceeding a hard limit.
 */
export function recordResourceUsage(
  budget,
  usageDelta = {},
  { stage = "criticalCorrections", counters = {}, enforceHardLimit = false } = {},
) {
  if (!budget || typeof budget !== "object") {
    throw badArgs("recordResourceUsage requires a budget object");
  }
  if (!STAGE_SET.has(stage)) {
    throw badArgs(`Invalid budget stage "${String(stage)}"`, { stage });
  }
  if (!usageDelta || typeof usageDelta !== "object" || Array.isArray(usageDelta)) {
    throw badArgs("usageDelta must be a plain object");
  }

  const nextMeasured = { ...budget.measured };
  const nextAvailability = { ...budget.availability };
  const nextStageUsed = {};
  for (const st of BUDGET_STAGES) {
    nextStageUsed[st] = { ...(budget.stageUsed?.[st] || {}) };
  }
  const nextCounters = { ...budget.counters };

  for (const [dim, delta] of Object.entries(usageDelta)) {
    if (!DIMENSION_SET.has(dim)) {
      throw badArgs(`Unknown budget dimension "${dim}"`, { dim });
    }
    if (delta === null || delta === undefined) {
      continue;
    }
    if (!isNonNegativeFinite(delta)) {
      throw badArgs(`Usage delta for "${dim}" must be a non-negative finite number`, { dim, delta });
    }

    const current = nextMeasured[dim] === null || nextMeasured[dim] === undefined ? 0 : nextMeasured[dim];
    const updated = current + delta;
    const hardLimit = budget.hardLimits?.[dim];

    if (enforceHardLimit && hardLimit !== null && hardLimit !== undefined && updated > hardLimit) {
      throw new FormforgeError(
        `Recording ${delta} for "${dim}" would exceed hard budget (${updated} > ${hardLimit}).`,
        "BUDGET_EXHAUSTED",
        EXIT_CODES.BLOCKED,
        { dimension: dim, current, delta, hardLimit },
      );
    }

    nextMeasured[dim] = updated;
    nextAvailability[dim] = "MEASURED";
    const prevStage = nextStageUsed[stage][dim] === null || nextStageUsed[stage][dim] === undefined ? 0 : nextStageUsed[stage][dim];
    nextStageUsed[stage][dim] = prevStage + delta;
  }

  if (counters && typeof counters === "object" && !Array.isArray(counters)) {
    for (const [key, delta] of Object.entries(counters)) {
      if (!COUNTER_SET.has(key)) {
        throw badArgs(`Unknown activity counter "${key}"`, { key });
      }
      if (!isNonNegativeFinite(delta)) {
        throw badArgs(`Activity counter delta for "${key}" must be a non-negative finite number`, { key, delta });
      }
      nextCounters[key] = Number(nextCounters[key] || 0) + delta;
    }
  }

  const nextBudget = {
    ...budget,
    measured: nextMeasured,
    availability: nextAvailability,
    stageUsed: nextStageUsed,
    counters: nextCounters,
  };

  return {
    budget: nextBudget,
    status: checkBudgetStatus(nextBudget),
  };
}

/**
 * Build the auditable Part 4.3 resource summary.
 * Missing measurements are explicitly reported as `"UNAVAILABLE"`, never `0`.
 */
export function summarizeResourceReport(budget, { stopReason = null } = {}) {
  const status = checkBudgetStatus(budget);
  const measuredConsumption = {};
  const remainingBudget = {};

  for (const dim of BUDGET_DIMENSIONS) {
    const val = budget?.measured?.[dim] ?? null;
    measuredConsumption[dim] = val === null ? "UNAVAILABLE" : val;
    const rem = status.remaining[dim];
    remainingBudget[dim] = rem.status === "MEASURED" ? rem.value : rem.status;
  }

  return {
    profile: budget?.profile ?? null,
    workflowMode: budget?.workflowMode ?? null,
    twoAgentRecommended: Boolean(budget?.twoAgentRecommended),
    configuredBudget: { ...(budget?.hardLimits || {}) },
    measuredConsumption,
    remainingBudget,
    unavailableDimensions: BUDGET_DIMENSIONS.filter((dim) => (budget?.measured?.[dim] ?? null) === null),
    stageAllocations: budget?.stageAllocations || {},
    stageUsed: budget?.stageUsed || {},
    exhausted: status.exhausted,
    breachedDimensions: status.breachedDimensions,
    builderCycles: Number(budget?.counters?.builderCycles || 0),
    criticInspections: Number(budget?.counters?.criticInspections || 0),
    browserExperiments: Number(budget?.counters?.browserExperiments || 0),
    acceptedPatches: Number(budget?.counters?.acceptedPatches || 0),
    rejectedPatches: Number(budget?.counters?.rejectedPatches || 0),
    stopReason: stopReason ?? null,
  };
}
