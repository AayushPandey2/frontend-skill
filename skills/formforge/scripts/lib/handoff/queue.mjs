/**
 * Structured two-agent communication contracts, deduplication, and issue lifecycle
 * queue for Formforge v6.0.0-alpha.7.
 *
 * - Zero third-party dependencies (Node.js >=18.18.0 built-ins + lib/core/* only).
 * - Enforces Builder/Critic role separation (builder cannot self-resolve issues).
 * - Validates critic reports compatibly against assets/schemas/issue.schema.json
 *   and handoff envelopes against assets/schemas/handoff-message.schema.json.
 */
import { hashBufferSha256 } from "../core/io.mjs";
import { EXIT_CODES, FormforgeError, badArgs } from "../core/errors.mjs";
import { validateSchema } from "../core/schema.mjs";

export const ISSUE_LIFECYCLE_STATES = Object.freeze({
  OPEN: "OPEN",
  ASSIGNED: "ASSIGNED",
  IN_PROGRESS: "IN_PROGRESS",
  READY_FOR_REVIEW: "READY_FOR_REVIEW",
  VERIFIED_RESOLVED: "VERIFIED_RESOLVED",
  REJECTED: "REJECTED",
  REOPENED: "REOPENED",
  DEFERRED: "DEFERRED",
  BLOCKED: "BLOCKED",
});

export const ISSUE_LIFECYCLE_STATE_LIST = Object.freeze(Object.values(ISSUE_LIFECYCLE_STATES));

export const BUILDER_DISPOSITIONS = Object.freeze({
  FIXED: "FIXED",
  PARTIALLY_FIXED: "PARTIALLY_FIXED",
  NOT_REPRODUCED: "NOT_REPRODUCED",
  INTENTIONALLY_RETAINED: "INTENTIONALLY_RETAINED",
  BLOCKED: "BLOCKED",
  NEEDS_CLARIFICATION: "NEEDS_CLARIFICATION",
});

export const BUILDER_DISPOSITION_LIST = Object.freeze(Object.values(BUILDER_DISPOSITIONS));

export const CRITIC_VERDICTS = Object.freeze({
  VERIFIED_RESOLVED: "VERIFIED_RESOLVED",
  REOPENED: "REOPENED",
  REJECTED: "REJECTED",
  DEFERRED: "DEFERRED",
  BLOCKED: "BLOCKED",
});

export const ISSUE_CATEGORIES = Object.freeze([
  "functional",
  "responsive",
  "accessibility",
  "contrast",
  "fonts",
  "network",
  "console",
  "performance",
  "motion",
  "ruv",
  "substance",
  "copy",
  "security",
  "static",
  "environment",
  "visual",
  "typography",
  "layout",
  "assets",
  "hierarchy",
]);

export const ISSUE_SEVERITIES = Object.freeze([
  "BLOCKER",
  "CRITICAL",
  "MAJOR",
  "MINOR",
  "INFORMATIONAL",
]);

export const HIGH_PRIORITY_SEVERITIES = Object.freeze(["BLOCKER", "CRITICAL", "MAJOR"]);

const ISSUE_STATE_SET = new Set(ISSUE_LIFECYCLE_STATE_LIST);
const BUILDER_DISPOSITION_SET = new Set(BUILDER_DISPOSITION_LIST);
const CATEGORY_SET = new Set(ISSUE_CATEGORIES);
const SEVERITY_SET = new Set(ISSUE_SEVERITIES);
const HIGH_PRIORITY_SET = new Set(HIGH_PRIORITY_SEVERITIES);
const ISSUE_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/;

export const ISSUE_LIFECYCLE_TRANSITIONS = Object.freeze({
  [ISSUE_LIFECYCLE_STATES.OPEN]: Object.freeze([
    ISSUE_LIFECYCLE_STATES.ASSIGNED,
    ISSUE_LIFECYCLE_STATES.IN_PROGRESS,
    ISSUE_LIFECYCLE_STATES.BLOCKED,
    ISSUE_LIFECYCLE_STATES.DEFERRED,
    ISSUE_LIFECYCLE_STATES.REJECTED,
  ]),
  [ISSUE_LIFECYCLE_STATES.ASSIGNED]: Object.freeze([
    ISSUE_LIFECYCLE_STATES.IN_PROGRESS,
    ISSUE_LIFECYCLE_STATES.READY_FOR_REVIEW,
    ISSUE_LIFECYCLE_STATES.BLOCKED,
    ISSUE_LIFECYCLE_STATES.DEFERRED,
    ISSUE_LIFECYCLE_STATES.REJECTED,
  ]),
  [ISSUE_LIFECYCLE_STATES.IN_PROGRESS]: Object.freeze([
    ISSUE_LIFECYCLE_STATES.READY_FOR_REVIEW,
    ISSUE_LIFECYCLE_STATES.BLOCKED,
    ISSUE_LIFECYCLE_STATES.DEFERRED,
    ISSUE_LIFECYCLE_STATES.REJECTED,
  ]),
  [ISSUE_LIFECYCLE_STATES.READY_FOR_REVIEW]: Object.freeze([
    ISSUE_LIFECYCLE_STATES.VERIFIED_RESOLVED,
    ISSUE_LIFECYCLE_STATES.REOPENED,
    ISSUE_LIFECYCLE_STATES.REJECTED,
    ISSUE_LIFECYCLE_STATES.DEFERRED,
    ISSUE_LIFECYCLE_STATES.BLOCKED,
  ]),
  [ISSUE_LIFECYCLE_STATES.VERIFIED_RESOLVED]: Object.freeze([
    ISSUE_LIFECYCLE_STATES.REOPENED,
  ]),
  [ISSUE_LIFECYCLE_STATES.REOPENED]: Object.freeze([
    ISSUE_LIFECYCLE_STATES.ASSIGNED,
    ISSUE_LIFECYCLE_STATES.IN_PROGRESS,
    ISSUE_LIFECYCLE_STATES.READY_FOR_REVIEW,
    ISSUE_LIFECYCLE_STATES.BLOCKED,
    ISSUE_LIFECYCLE_STATES.DEFERRED,
    ISSUE_LIFECYCLE_STATES.REJECTED,
  ]),
  [ISSUE_LIFECYCLE_STATES.BLOCKED]: Object.freeze([
    ISSUE_LIFECYCLE_STATES.OPEN,
    ISSUE_LIFECYCLE_STATES.ASSIGNED,
    ISSUE_LIFECYCLE_STATES.IN_PROGRESS,
    ISSUE_LIFECYCLE_STATES.READY_FOR_REVIEW,
    ISSUE_LIFECYCLE_STATES.DEFERRED,
    ISSUE_LIFECYCLE_STATES.REJECTED,
  ]),
  [ISSUE_LIFECYCLE_STATES.DEFERRED]: Object.freeze([
    ISSUE_LIFECYCLE_STATES.OPEN,
    ISSUE_LIFECYCLE_STATES.ASSIGNED,
    ISSUE_LIFECYCLE_STATES.REOPENED,
    ISSUE_LIFECYCLE_STATES.REJECTED,
  ]),
  [ISSUE_LIFECYCLE_STATES.REJECTED]: Object.freeze([
    ISSUE_LIFECYCLE_STATES.REOPENED,
  ]),
});

function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function isNonEmptyString(v) {
  return typeof v === "string" && v.trim().length > 0;
}

function normalizeText(v) {
  return String(v || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/**
 * Normalize a viewport object into `{ width, height, deviceScaleFactor? }` or null.
 */
function normalizeViewport(vp) {
  if (vp === null || vp === undefined) return null;
  if (typeof vp === "string") {
    const m = vp.trim().match(/^(\d+)\s*[xX×]\s*(\d+)$/);
    if (!m) return null;
    return { width: Number(m[1]), height: Number(m[2]) };
  }
  if (isPlainObject(vp) && Number.isInteger(vp.width) && vp.width >= 1 && Number.isInteger(vp.height) && vp.height >= 1) {
    const out = { width: vp.width, height: vp.height };
    if (typeof vp.deviceScaleFactor === "number" && Number.isFinite(vp.deviceScaleFactor) && vp.deviceScaleFactor >= 0.25) {
      out.deviceScaleFactor = vp.deviceScaleFactor;
    }
    return out;
  }
  return null;
}

/**
 * Validate an issue lifecycle transition and enforce builder/critic role boundaries.
 * @param {string} fromState
 * @param {string} toState
 * @param {{ actor?: string }} [options]
 */
export function assertValidIssueTransition(fromState, toState, { actor = "controller" } = {}) {
  if (!ISSUE_STATE_SET.has(fromState)) {
    throw new FormforgeError(
      `Invalid source issue lifecycle state "${String(fromState)}".`,
      "INVALID_ISSUE_TRANSITION",
      EXIT_CODES.CHECK_FAILED,
      { fromState, toState },
    );
  }
  if (!ISSUE_STATE_SET.has(toState)) {
    throw new FormforgeError(
      `Invalid target issue lifecycle state "${String(toState)}".`,
      "INVALID_ISSUE_TRANSITION",
      EXIT_CODES.CHECK_FAILED,
      { fromState, toState },
    );
  }

  // Enforce strict role separation: builder cannot self-certify VERIFIED_RESOLVED
  if (toState === ISSUE_LIFECYCLE_STATES.VERIFIED_RESOLVED && actor !== "critic") {
    throw new FormforgeError(
      `Role "${actor}" cannot mark an issue VERIFIED_RESOLVED; independent critic verification is required.`,
      "ROLE_VIOLATION_SELF_CERTIFICATION",
      EXIT_CODES.CHECK_FAILED,
      { fromState, toState, actor },
    );
  }

  const allowed = ISSUE_LIFECYCLE_TRANSITIONS[fromState];
  if (!allowed.includes(toState)) {
    throw new FormforgeError(
      `Invalid issue lifecycle transition: ${fromState} -> ${toState}. Allowed: ${allowed.join(", ")}.`,
      "INVALID_ISSUE_TRANSITION",
      EXIT_CODES.CHECK_FAILED,
      { fromState, toState, allowedTransitions: [...allowed] },
    );
  }
}

/**
 * Compute a deterministic fingerprint for deduplicating repeated underlying findings.
 * Ignores transient evidence paths/timestamps so the same issue reported twice merges cleanly.
 *
 * @param {Record<string, any>} report
 * @returns {string}
 */
export function computeIssueFingerprint(report) {
  const route = normalizeText(report?.route || "/");
  const vp = normalizeViewport(report?.viewport);
  const vpKey = vp ? `${vp.width}x${vp.height}` : "any";
  const category = normalizeText(report?.category);
  const selector = normalizeText(report?.target?.selector || report?.selector || "");
  const ruleId = normalizeText(report?.ruleId || "");
  const observed = normalizeText(report?.observed || "");
  const key = [route, vpKey, category, ruleId, selector, observed].join("|");
  return hashBufferSha256(key).slice(0, 24);
}

/**
 * Validate a Critic Report strictly and normalize it into a canonical issue record
 * compatible with `assets/schemas/issue.schema.json`.
 *
 * @param {Record<string, any>} report
 * @param {{ expectedTaskId?: string | null }} [options]
 */
export function validateCriticReport(report, { expectedTaskId = null } = {}) {
  const errors = [];
  if (!isPlainObject(report)) {
    return {
      valid: false,
      errors: [{ field: "report", code: "INVALID_MESSAGE", message: "Critic report must be a plain object." }],
      normalized: null,
    };
  }

  const id = report.issueId ?? report.id;
  if (!isNonEmptyString(id) || !ISSUE_ID_RE.test(id.trim())) {
    errors.push({ field: "issueId", code: "INVALID_ISSUE_ID", message: "Critic report requires a valid issueId/id." });
  }

  const taskId = report.taskId;
  if (expectedTaskId !== null && expectedTaskId !== undefined) {
    if (!isNonEmptyString(taskId)) {
      errors.push({ field: "taskId", code: "MISSING_TASK_ID", message: "Critic report requires taskId." });
    } else if (taskId.trim() !== expectedTaskId) {
      errors.push({
        field: "taskId",
        code: "TASK_ID_MISMATCH",
        message: `Critic report taskId "${taskId}" does not match active taskId "${expectedTaskId}".`,
      });
    }
  } else if (taskId !== undefined && taskId !== null && !isNonEmptyString(taskId)) {
    errors.push({ field: "taskId", code: "INVALID_TASK_ID", message: "taskId must be a non-empty string if provided." });
  }

  if (!isNonEmptyString(report.route)) {
    errors.push({ field: "route", code: "MISSING_ROUTE", message: "Critic report requires route." });
  }

  const viewport = normalizeViewport(report.viewport);
  if (report.viewport !== undefined && report.viewport !== null && !viewport) {
    errors.push({
      field: "viewport",
      code: "INVALID_VIEWPORT",
      message: "viewport must be { width, height } or \"WxH\" string.",
    });
  }

  if (!isNonEmptyString(report.category) || !CATEGORY_SET.has(report.category)) {
    errors.push({
      field: "category",
      code: "INVALID_CATEGORY",
      message: `category must be one of: ${ISSUE_CATEGORIES.join(", ")}.`,
    });
  }

  if (!isNonEmptyString(report.severity) || !SEVERITY_SET.has(report.severity)) {
    errors.push({
      field: "severity",
      code: "INVALID_SEVERITY",
      message: `severity must be one of: ${ISSUE_SEVERITIES.join(", ")}.`,
    });
  }

  const rawEvidence = Array.isArray(report.evidence)
    ? report.evidence
    : report.evidence !== undefined && report.evidence !== null
      ? [report.evidence]
      : [];
  const evidence = rawEvidence.filter(
    (item) => (typeof item === "string" && item.trim().length > 0) || isPlainObject(item),
  );
  if (evidence.length === 0) {
    errors.push({
      field: "evidence",
      code: "MISSING_EVIDENCE",
      message: "Critic report requires at least one traceable evidence reference.",
    });
  }

  if (!isNonEmptyString(report.observed)) {
    errors.push({ field: "observed", code: "MISSING_OBSERVED", message: "Critic report requires actual observed behavior." });
  }
  if (!isNonEmptyString(report.expected)) {
    errors.push({ field: "expected", code: "MISSING_EXPECTED", message: "Critic report requires expected behavior." });
  }
  if (!isNonEmptyString(report.whyItMatters)) {
    errors.push({ field: "whyItMatters", code: "MISSING_WHY_IT_MATTERS", message: "Critic report requires whyItMatters." });
  }

  const suggestedCorrection = report.suggestedCorrection ?? report.recommendedCorrection;
  if (!isNonEmptyString(suggestedCorrection)) {
    errors.push({
      field: "suggestedCorrection",
      code: "MISSING_SUGGESTED_CORRECTION",
      message: "Critic report requires suggestedCorrection / recommendedCorrection.",
    });
  }

  const verificationProcedure = report.verificationProcedure;
  const vpValid =
    isNonEmptyString(verificationProcedure) ||
    (Array.isArray(verificationProcedure) &&
      verificationProcedure.length > 0 &&
      verificationProcedure.every((step) => isNonEmptyString(step)));
  if (!vpValid) {
    errors.push({
      field: "verificationProcedure",
      code: "MISSING_VERIFICATION_PROCEDURE",
      message: "Critic report requires verificationProcedure (non-empty string or string array).",
    });
  }

  const relatedIssueIds = Array.isArray(report.relatedIssueIds) ? report.relatedIssueIds : [];
  if (!relatedIssueIds.every((rid) => typeof rid === "string")) {
    errors.push({
      field: "relatedIssueIds",
      code: "INVALID_RELATED_ISSUE_IDS",
      message: "relatedIssueIds must be an array of strings.",
    });
  }

  const hasConfidence =
    report.confidence !== undefined &&
    report.confidence !== null &&
    (typeof report.confidence === "number"
      ? Number.isFinite(report.confidence) && report.confidence >= 0 && report.confidence <= 1
      : isNonEmptyString(report.confidence));
  const hasUncertainty = isNonEmptyString(report.uncertainty);
  if (!hasConfidence && !hasUncertainty) {
    errors.push({
      field: "confidence",
      code: "MISSING_CONFIDENCE_OR_UNCERTAINTY",
      message: "Critic report must declare confidence (0..1 or label) or uncertainty.",
    });
  }
  if (
    typeof report.confidence === "number" &&
    (!Number.isFinite(report.confidence) || report.confidence < 0 || report.confidence > 1)
  ) {
    errors.push({
      field: "confidence",
      code: "INVALID_CONFIDENCE",
      message: "Numeric confidence must be between 0 and 1.",
    });
  }

  if (errors.length > 0) {
    return { valid: false, errors, normalized: null };
  }

  const normalizedRuleId =
    isNonEmptyString(report.ruleId) && /^[A-Za-z0-9._-]+$/.test(report.ruleId.trim())
      ? report.ruleId.trim()
      : `critic.${report.category}.${report.severity.toLowerCase()}`;

  const schemaRecord = {
    id: id.trim(),
    ruleId: normalizedRuleId,
    category: report.category,
    severity: report.severity,
    status: report.status && ["CONFIRMED", "REVIEW_SIGNAL", "INCOMPLETE", "UNSUPPORTED", "UNVERIFIED", "RESOLVED"].includes(report.status)
      ? report.status
      : "CONFIRMED",
    route: report.route.trim(),
    viewport,
    target: isPlainObject(report.target)
      ? report.target
      : isNonEmptyString(report.selector)
        ? { selector: report.selector.trim() }
        : null,
    expected: report.expected.trim(),
    observed: report.observed.trim(),
    reproduction: Array.isArray(report.reproduction) ? report.reproduction.filter((s) => typeof s === "string") : [],
    evidence,
    sourceLocations: Array.isArray(report.sourceLocations) ? report.sourceLocations : [],
    criticalRequirement:
      typeof report.criticalRequirement === "boolean"
        ? report.criticalRequirement
        : HIGH_PRIORITY_SET.has(report.severity),
    recommendedCorrection: suggestedCorrection.trim(),
    taskId: isNonEmptyString(taskId) ? taskId.trim() : null,
    whyItMatters: report.whyItMatters.trim(),
    verificationProcedure: Array.isArray(verificationProcedure)
      ? verificationProcedure.map((s) => s.trim())
      : verificationProcedure.trim(),
    relatedIssueIds: [...new Set(relatedIssueIds.map((r) => r.trim()).filter(Boolean))],
    confidence: report.confidence ?? null,
    uncertainty: hasUncertainty ? report.uncertainty.trim() : null,
    lifecycleState: ISSUE_LIFECYCLE_STATES.OPEN,
  };

  const schemaCheck = validateSchema("issue", schemaRecord);
  if (!schemaCheck.valid) {
    return {
      valid: false,
      errors: schemaCheck.errors.map((e) => ({
        field: e.instancePath || "/",
        code: "ISSUE_SCHEMA_VALIDATION_FAILED",
        message: e.message,
      })),
      normalized: null,
    };
  }

  return { valid: true, errors: [], normalized: schemaRecord };
}

/**
 * Validate a Builder Response strictly against the Part 5.2 contract.
 * @param {Record<string, any>} response
 * @param {{ expectedTaskId?: string | null }} [options]
 */
export function validateBuilderResponse(response, { expectedTaskId = null } = {}) {
  const errors = [];
  if (!isPlainObject(response)) {
    return {
      valid: false,
      errors: [{ field: "response", code: "INVALID_MESSAGE", message: "Builder response must be a plain object." }],
      normalized: null,
    };
  }

  if (expectedTaskId !== null && expectedTaskId !== undefined) {
    if (!isNonEmptyString(response.taskId)) {
      errors.push({ field: "taskId", code: "MISSING_TASK_ID", message: "Builder response requires taskId." });
    } else if (response.taskId.trim() !== expectedTaskId) {
      errors.push({
        field: "taskId",
        code: "TASK_ID_MISMATCH",
        message: `Builder response taskId "${response.taskId}" does not match active taskId "${expectedTaskId}".`,
      });
    }
  }

  if (!isNonEmptyString(response.issueId)) {
    errors.push({ field: "issueId", code: "MISSING_ISSUE_ID", message: "Builder response requires issueId." });
  }

  if (!isNonEmptyString(response.disposition) || !BUILDER_DISPOSITION_SET.has(response.disposition)) {
    errors.push({
      field: "disposition",
      code: "INVALID_DISPOSITION",
      message: `disposition must be one of: ${BUILDER_DISPOSITION_LIST.join(", ")}.`,
    });
  }

  if (!Array.isArray(response.filesChanged) || !response.filesChanged.every((f) => typeof f === "string")) {
    errors.push({
      field: "filesChanged",
      code: "INVALID_FILES_CHANGED",
      message: "filesChanged must be an array of file paths.",
    });
  }

  if (!isNonEmptyString(response.summary)) {
    errors.push({ field: "summary", code: "MISSING_SUMMARY", message: "Builder response requires summary." });
  }

  const vp = response.verificationPerformed;
  const vpValid =
    isNonEmptyString(vp) ||
    (Array.isArray(vp) && vp.length > 0 && vp.every((item) => isNonEmptyString(item)));
  if (!vpValid) {
    errors.push({
      field: "verificationPerformed",
      code: "MISSING_VERIFICATION_PERFORMED",
      message: "Builder response requires verificationPerformed (string or non-empty string array).",
    });
  }

  if (
    response.remainingConcerns !== undefined &&
    response.remainingConcerns !== null &&
    typeof response.remainingConcerns !== "string" &&
    !(Array.isArray(response.remainingConcerns) && response.remainingConcerns.every((c) => typeof c === "string"))
  ) {
    errors.push({
      field: "remainingConcerns",
      code: "INVALID_REMAINING_CONCERNS",
      message: "remainingConcerns must be a string, array of strings, or null.",
    });
  }

  if (errors.length > 0) {
    return { valid: false, errors, normalized: null };
  }

  return {
    valid: true,
    errors: [],
    normalized: {
      taskId: isNonEmptyString(response.taskId) ? response.taskId.trim() : null,
      issueId: response.issueId.trim(),
      disposition: response.disposition,
      filesChanged: [...new Set(response.filesChanged.map((f) => f.trim()).filter(Boolean))],
      summary: response.summary.trim(),
      verificationPerformed: Array.isArray(vp) ? vp.map((s) => s.trim()) : vp.trim(),
      remainingConcerns:
        response.remainingConcerns === undefined || response.remainingConcerns === null
          ? null
          : Array.isArray(response.remainingConcerns)
            ? response.remainingConcerns.map((s) => s.trim()).filter(Boolean)
            : response.remainingConcerns.trim() || null,
      at: isNonEmptyString(response.at) ? response.at.trim() : new Date().toISOString(),
    },
  };
}

/**
 * Validate a handoff message envelope against `handoff-message.schema.json`.
 */
export function validateHandoffMessageEnvelope(envelope) {
  return validateSchema("handoff-message", envelope);
}

/**
 * Enqueue a Critic Report into the issue queue with deduplication and reopen detection.
 * Does NOT mutate the input `issues` array.
 *
 * @param {Array<Record<string, any>>} issues
 * @param {Record<string, any>} report
 * @param {{ expectedTaskId?: string | null, at?: string, actor?: string }} [options]
 */
export function enqueueCriticIssue(
  issues,
  report,
  { expectedTaskId = null, at = new Date().toISOString(), actor = "critic" } = {},
) {
  if (!Array.isArray(issues)) {
    throw badArgs("enqueueCriticIssue requires an issues array");
  }
  if (actor !== "critic" && actor !== "controller") {
    throw new FormforgeError(
      `Only critic or controller may enqueue critic reports (received actor: "${actor}").`,
      "ROLE_VIOLATION",
      EXIT_CODES.CHECK_FAILED,
      { actor },
    );
  }

  const check = validateCriticReport(report, { expectedTaskId });
  if (!check.valid) {
    const isTaskMismatch = check.errors.some((e) => e.code === "TASK_ID_MISMATCH");
    throw new FormforgeError(
      `Invalid critic report: ${check.errors.map((e) => `${e.field}: ${e.message}`).join("; ")}`,
      isTaskMismatch ? "TASK_ID_MISMATCH" : "INVALID_CRITIC_REPORT",
      EXIT_CODES.CHECK_FAILED,
      { errors: check.errors },
    );
  }

  const norm = check.normalized;
  const fingerprint = computeIssueFingerprint(norm);
  const existingIdx = issues.findIndex(
    (item) => item.id === norm.id || item.fingerprint === fingerprint,
  );

  if (existingIdx >= 0) {
    const existing = issues[existingIdx];
    const prevState = existing.lifecycleState || ISSUE_LIFECYCLE_STATES.OPEN;
    const isDuplicateId = existing.id === norm.id;
    const mergedEvidence = [...(Array.isArray(existing.evidence) ? existing.evidence : [])];
    for (const ev of norm.evidence) {
      const evKey = typeof ev === "string" ? ev : JSON.stringify(ev);
      if (!mergedEvidence.some((e) => (typeof e === "string" ? e : JSON.stringify(e)) === evKey)) {
        mergedEvidence.push(ev);
      }
    }
    const mergedRelated = [
      ...new Set([
        ...(Array.isArray(existing.relatedIssueIds) ? existing.relatedIssueIds : []),
        ...(Array.isArray(norm.relatedIssueIds) ? norm.relatedIssueIds : []),
      ]),
    ];

    if (prevState === ISSUE_LIFECYCLE_STATES.VERIFIED_RESOLVED) {
      assertValidIssueTransition(prevState, ISSUE_LIFECYCLE_STATES.REOPENED, { actor });
      const reopened = {
        ...existing,
        evidence: mergedEvidence,
        relatedIssueIds: mergedRelated,
        lifecycleState: ISSUE_LIFECYCLE_STATES.REOPENED,
        status: "CONFIRMED",
        reopenCount: Number(existing.reopenCount || 0) + 1,
        recurrenceCount: Number(existing.recurrenceCount || 1) + 1,
        updatedAt: at,
        history: [
          ...(Array.isArray(existing.history) ? existing.history : []),
          {
            event: "REOPENED",
            fromState: prevState,
            toState: ISSUE_LIFECYCLE_STATES.REOPENED,
            actor,
            at,
            note: isDuplicateId
              ? `Previously verified-resolved issue "${existing.id}" reappeared.`
              : `Underlying issue matched fingerprint of verified-resolved "${existing.id}".`,
            reportedIssueId: norm.id,
          },
        ],
      };
      const nextIssues = issues.map((item, idx) => (idx === existingIdx ? reopened : item));
      return { action: "REOPENED", deduplicated: true, reappeared: true, issue: reopened, issues: nextIssues };
    }

    const updated = {
      ...existing,
      evidence: mergedEvidence,
      relatedIssueIds: mergedRelated,
      recurrenceCount: Number(existing.recurrenceCount || 1) + 1,
      updatedAt: at,
      history: [
        ...(Array.isArray(existing.history) ? existing.history : []),
        {
          event: "DUPLICATE_REPORT_MERGED",
          fromState: prevState,
          toState: prevState,
          actor,
          at,
          note: isDuplicateId
            ? `Duplicate issueId "${norm.id}" merged with existing active issue.`
            : `Matching fingerprint merged into active issue "${existing.id}".`,
          reportedIssueId: norm.id,
        },
      ],
    };
    const nextIssues = issues.map((item, idx) => (idx === existingIdx ? updated : item));
    return { action: "DEDUPLICATED", deduplicated: true, reappeared: false, issue: updated, issues: nextIssues };
  }

  const created = {
    ...norm,
    fingerprint,
    lifecycleState: ISSUE_LIFECYCLE_STATES.OPEN,
    assignee: null,
    recurrenceCount: 1,
    reopenCount: 0,
    builderResponses: [],
    criticVerifications: [],
    createdAt: at,
    updatedAt: at,
    history: [
      {
        event: "CREATED",
        fromState: null,
        toState: ISSUE_LIFECYCLE_STATES.OPEN,
        actor,
        at,
        note: `Reported via critic contract (${norm.severity}/${norm.category}).`,
      },
    ],
  };

  return {
    action: "CREATED",
    deduplicated: false,
    reappeared: false,
    issue: created,
    issues: [...issues, created],
  };
}

/**
 * Assign an issue (typically to "builder") and optionally transition to IN_PROGRESS.
 */
export function assignIssue(
  issues,
  issueId,
  { assignee = "builder", nextState = ISSUE_LIFECYCLE_STATES.ASSIGNED, actor = "controller", at = new Date().toISOString() } = {},
) {
  const idx = issues.findIndex((item) => item.id === issueId);
  if (idx < 0) {
    throw new FormforgeError(`Issue "${issueId}" not found in queue.`, "ISSUE_NOT_FOUND", EXIT_CODES.CHECK_FAILED, { issueId });
  }
  const existing = issues[idx];
  const fromState = existing.lifecycleState || ISSUE_LIFECYCLE_STATES.OPEN;
  assertValidIssueTransition(fromState, nextState, { actor });

  const updated = {
    ...existing,
    assignee,
    lifecycleState: nextState,
    updatedAt: at,
    history: [
      ...(Array.isArray(existing.history) ? existing.history : []),
      {
        event: "ASSIGNED",
        fromState,
        toState: nextState,
        actor,
        assignee,
        at,
      },
    ],
  };
  return { issue: updated, issues: issues.map((item, i) => (i === idx ? updated : item)) };
}

/**
 * Record a Builder Response on an issue. Builder responses NEVER resolve an issue to
 * VERIFIED_RESOLVED; fixes move to READY_FOR_REVIEW for independent critic verification.
 */
export function recordBuilderResponse(
  issues,
  response,
  { expectedTaskId = null, actor = "builder", at = new Date().toISOString() } = {},
) {
  if (!Array.isArray(issues)) {
    throw badArgs("recordBuilderResponse requires an issues array");
  }
  if (actor === "critic") {
    throw new FormforgeError(
      "Critic agent cannot submit builder responses.",
      "ROLE_VIOLATION",
      EXIT_CODES.CHECK_FAILED,
      { actor },
    );
  }

  const check = validateBuilderResponse(response, { expectedTaskId });
  if (!check.valid) {
    const isTaskMismatch = check.errors.some((e) => e.code === "TASK_ID_MISMATCH");
    throw new FormforgeError(
      `Invalid builder response: ${check.errors.map((e) => `${e.field}: ${e.message}`).join("; ")}`,
      isTaskMismatch ? "TASK_ID_MISMATCH" : "INVALID_BUILDER_RESPONSE",
      EXIT_CODES.CHECK_FAILED,
      { errors: check.errors },
    );
  }

  const norm = check.normalized;
  const idx = issues.findIndex((item) => item.id === norm.issueId);
  if (idx < 0) {
    throw new FormforgeError(
      `Issue "${norm.issueId}" not found in queue.`,
      "ISSUE_NOT_FOUND",
      EXIT_CODES.CHECK_FAILED,
      { issueId: norm.issueId },
    );
  }

  const existing = issues[idx];
  const fromState = existing.lifecycleState || ISSUE_LIFECYCLE_STATES.OPEN;
  const toState =
    norm.disposition === BUILDER_DISPOSITIONS.BLOCKED ||
    norm.disposition === BUILDER_DISPOSITIONS.NEEDS_CLARIFICATION
      ? ISSUE_LIFECYCLE_STATES.BLOCKED
      : ISSUE_LIFECYCLE_STATES.READY_FOR_REVIEW;

  // Allow direct OPEN -> ASSIGNED -> READY_FOR_REVIEW when builder directly picks up an open issue
  const historyAdditions = [];
  let effectiveFrom = fromState;
  if (fromState === ISSUE_LIFECYCLE_STATES.OPEN) {
    historyAdditions.push({
      event: "AUTO_ASSIGNED_FOR_RESPONSE",
      fromState: ISSUE_LIFECYCLE_STATES.OPEN,
      toState: ISSUE_LIFECYCLE_STATES.ASSIGNED,
      actor,
      at,
    });
    effectiveFrom = ISSUE_LIFECYCLE_STATES.ASSIGNED;
  }

  assertValidIssueTransition(effectiveFrom, toState, { actor });

  const responseEntry = { ...norm, at };
  historyAdditions.push({
    event: "BUILDER_RESPONSE",
    fromState: effectiveFrom,
    toState,
    actor,
    disposition: norm.disposition,
    filesChanged: norm.filesChanged,
    summary: norm.summary,
    at,
  });

  const updated = {
    ...existing,
    lifecycleState: toState,
    updatedAt: at,
    builderResponses: [...(Array.isArray(existing.builderResponses) ? existing.builderResponses : []), responseEntry],
    history: [...(Array.isArray(existing.history) ? existing.history : []), ...historyAdditions],
  };

  return {
    issue: updated,
    issues: issues.map((item, i) => (i === idx ? updated : item)),
  };
}

/**
 * Record an independent Critic Verification verdict on an issue.
 */
export function recordCriticVerification(
  issues,
  verification,
  { expectedTaskId = null, actor = "critic", at = new Date().toISOString() } = {},
) {
  if (!Array.isArray(issues)) {
    throw badArgs("recordCriticVerification requires an issues array");
  }
  if (!isPlainObject(verification)) {
    throw badArgs("recordCriticVerification requires a verification object");
  }
  if (expectedTaskId !== null && expectedTaskId !== undefined) {
    if (!isNonEmptyString(verification.taskId) || verification.taskId.trim() !== expectedTaskId) {
      throw new FormforgeError(
        `Critic verification taskId "${String(verification.taskId)}" does not match active taskId "${expectedTaskId}".`,
        "TASK_ID_MISMATCH",
        EXIT_CODES.CHECK_FAILED,
        { expectedTaskId, receivedTaskId: verification.taskId ?? null },
      );
    }
  }

  const issueId = verification.issueId;
  if (!isNonEmptyString(issueId)) {
    throw badArgs("Critic verification requires issueId");
  }
  const verdict = verification.verdict;
  if (!isNonEmptyString(verdict) || !Object.prototype.hasOwnProperty.call(CRITIC_VERDICTS, verdict)) {
    throw new FormforgeError(
      `Invalid critic verdict "${String(verdict)}". Expected one of: ${Object.keys(CRITIC_VERDICTS).join(", ")}.`,
      "INVALID_CRITIC_VERDICT",
      EXIT_CODES.CHECK_FAILED,
      { verdict },
    );
  }

  if (actor !== "critic") {
    if (verdict === CRITIC_VERDICTS.VERIFIED_RESOLVED) {
      throw new FormforgeError(
        `Role "${actor}" cannot mark an issue VERIFIED_RESOLVED; independent critic verification is required.`,
        "ROLE_VIOLATION_SELF_CERTIFICATION",
        EXIT_CODES.CHECK_FAILED,
        { actor, issueId, verdict },
      );
    }
    throw new FormforgeError(
      `Only critic may record critic verification verdicts (received actor: "${actor}").`,
      "ROLE_VIOLATION",
      EXIT_CODES.CHECK_FAILED,
      { actor, issueId, verdict },
    );
  }

  const rawEvidence = Array.isArray(verification.evidence)
    ? verification.evidence
    : verification.evidence !== undefined && verification.evidence !== null
      ? [verification.evidence]
      : [];
  const evidence = rawEvidence.filter(
    (item) => (typeof item === "string" && item.trim().length > 0) || isPlainObject(item),
  );
  if (evidence.length === 0) {
    throw new FormforgeError(
      "Critic verification requires non-empty independent evidence.",
      "MISSING_EVIDENCE",
      EXIT_CODES.CHECK_FAILED,
      { issueId, verdict },
    );
  }

  const idx = issues.findIndex((item) => item.id === issueId.trim());
  if (idx < 0) {
    throw new FormforgeError(
      `Issue "${issueId}" not found in queue.`,
      "ISSUE_NOT_FOUND",
      EXIT_CODES.CHECK_FAILED,
      { issueId },
    );
  }

  const existing = issues[idx];
  const fromState = existing.lifecycleState || ISSUE_LIFECYCLE_STATES.OPEN;
  assertValidIssueTransition(fromState, verdict, { actor });

  const verificationRecord = {
    taskId: isNonEmptyString(verification.taskId) ? verification.taskId.trim() : null,
    issueId: issueId.trim(),
    verdict,
    evidence,
    summary: isNonEmptyString(verification.summary) ? verification.summary.trim() : null,
    at,
  };

  const updated = {
    ...existing,
    lifecycleState: verdict,
    status: verdict === CRITIC_VERDICTS.VERIFIED_RESOLVED ? "RESOLVED" : existing.status,
    reopenCount:
      verdict === CRITIC_VERDICTS.REOPENED
        ? Number(existing.reopenCount || 0) + 1
        : Number(existing.reopenCount || 0),
    updatedAt: at,
    criticVerifications: [
      ...(Array.isArray(existing.criticVerifications) ? existing.criticVerifications : []),
      verificationRecord,
    ],
    history: [
      ...(Array.isArray(existing.history) ? existing.history : []),
      {
        event: "CRITIC_VERIFICATION",
        fromState,
        toState: verdict,
        actor,
        verdict,
        summary: verificationRecord.summary,
        evidenceCount: evidence.length,
        at,
      },
    ],
  };

  return {
    issue: updated,
    issues: issues.map((item, i) => (i === idx ? updated : item)),
  };
}

/**
 * Produce an auditable summary of the issue lifecycle queue.
 */
export function summarizeIssueQueue(issues = []) {
  const byLifecycle = {};
  for (const st of ISSUE_LIFECYCLE_STATE_LIST) byLifecycle[st] = 0;

  let unresolvedCount = 0;
  let unresolvedHighPriorityCount = 0;
  let unresolvedCriticalCount = 0;
  let readyForReviewCount = 0;
  let resolvedCount = 0;
  let reopenedCount = 0;
  let repeatedIssuesCount = 0;

  for (const item of Array.isArray(issues) ? issues : []) {
    const state = item.lifecycleState || ISSUE_LIFECYCLE_STATES.OPEN;
    if (Object.prototype.hasOwnProperty.call(byLifecycle, state)) {
      byLifecycle[state] += 1;
    }

    const isClosed =
      state === ISSUE_LIFECYCLE_STATES.VERIFIED_RESOLVED ||
      state === ISSUE_LIFECYCLE_STATES.REJECTED ||
      state === ISSUE_LIFECYCLE_STATES.DEFERRED;

    if (state === ISSUE_LIFECYCLE_STATES.VERIFIED_RESOLVED) resolvedCount += 1;
    if (state === ISSUE_LIFECYCLE_STATES.READY_FOR_REVIEW) readyForReviewCount += 1;
    if (state === ISSUE_LIFECYCLE_STATES.REOPENED || Number(item.reopenCount || 0) > 0) reopenedCount += 1;
    if (Number(item.recurrenceCount || 1) >= 2) repeatedIssuesCount += 1;

    if (!isClosed) {
      unresolvedCount += 1;
      if (HIGH_PRIORITY_SET.has(item.severity)) {
        unresolvedHighPriorityCount += 1;
      }
      if (item.severity === "BLOCKER" || item.severity === "CRITICAL") {
        unresolvedCriticalCount += 1;
      }
    }
  }

  return {
    total: Array.isArray(issues) ? issues.length : 0,
    byLifecycle,
    unresolvedCount,
    unresolvedHighPriorityCount,
    unresolvedCriticalCount,
    readyForReviewCount,
    resolvedCount,
    reopenedCount,
    repeatedIssuesCount,
  };
}
