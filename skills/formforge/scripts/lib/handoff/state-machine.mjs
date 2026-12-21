/**
 * Explicit adaptive execution state machine for Formforge v6.0.0-alpha.7.
 *
 * - Zero third-party dependencies (Node.js >=18.18.0 built-ins + lib/core/* only).
 * - Never imports legacy lib/lifecycle/*.
 * - All state transitions are explicit, validated, and non-mutating on failure.
 */
import { EXIT_CODES, FormforgeError, badArgs } from "../core/errors.mjs";

export const EXECUTION_STATES = Object.freeze({
  INITIALIZING: "INITIALIZING",
  PLANNING: "PLANNING",
  BUILDING: "BUILDING",
  BROWSER_INSPECTION: "BROWSER_INSPECTION",
  CRITIQUE_PENDING: "CRITIQUE_PENDING",
  REFINEMENT: "REFINEMENT",
  VERIFICATION: "VERIFICATION",
  RECOVERY: "RECOVERY",
  CONVERGED: "CONVERGED",
  PARTIALLY_COMPLETE: "PARTIALLY_COMPLETE",
  QUALITY_BELOW_TARGET: "QUALITY_BELOW_TARGET",
  BUDGET_EXHAUSTED: "BUDGET_EXHAUSTED",
  BLOCKED: "BLOCKED",
  REGRESSION_HALTED: "REGRESSION_HALTED",
});

export const EXECUTION_STATE_LIST = Object.freeze(Object.values(EXECUTION_STATES));

export const TERMINAL_EXECUTION_STATES = Object.freeze([
  EXECUTION_STATES.CONVERGED,
  EXECUTION_STATES.PARTIALLY_COMPLETE,
  EXECUTION_STATES.QUALITY_BELOW_TARGET,
  EXECUTION_STATES.BUDGET_EXHAUSTED,
  EXECUTION_STATES.REGRESSION_HALTED,
]);

const EXECUTION_STATE_SET = new Set(EXECUTION_STATE_LIST);
const TERMINAL_STATE_SET = new Set(TERMINAL_EXECUTION_STATES);

export const ALLOWED_EXECUTION_TRANSITIONS = Object.freeze({
  [EXECUTION_STATES.INITIALIZING]: Object.freeze([
    EXECUTION_STATES.PLANNING,
    EXECUTION_STATES.BUILDING,
    EXECUTION_STATES.RECOVERY,
    EXECUTION_STATES.BLOCKED,
    EXECUTION_STATES.BUDGET_EXHAUSTED,
  ]),
  [EXECUTION_STATES.PLANNING]: Object.freeze([
    EXECUTION_STATES.BUILDING,
    EXECUTION_STATES.RECOVERY,
    EXECUTION_STATES.BLOCKED,
    EXECUTION_STATES.BUDGET_EXHAUSTED,
    EXECUTION_STATES.PARTIALLY_COMPLETE,
  ]),
  [EXECUTION_STATES.BUILDING]: Object.freeze([
    EXECUTION_STATES.BROWSER_INSPECTION,
    EXECUTION_STATES.VERIFICATION,
    EXECUTION_STATES.RECOVERY,
    EXECUTION_STATES.BLOCKED,
    EXECUTION_STATES.BUDGET_EXHAUSTED,
    EXECUTION_STATES.PARTIALLY_COMPLETE,
  ]),
  [EXECUTION_STATES.BROWSER_INSPECTION]: Object.freeze([
    EXECUTION_STATES.CRITIQUE_PENDING,
    EXECUTION_STATES.VERIFICATION,
    EXECUTION_STATES.RECOVERY,
    EXECUTION_STATES.BLOCKED,
    EXECUTION_STATES.BUDGET_EXHAUSTED,
    EXECUTION_STATES.REGRESSION_HALTED,
  ]),
  [EXECUTION_STATES.CRITIQUE_PENDING]: Object.freeze([
    EXECUTION_STATES.REFINEMENT,
    EXECUTION_STATES.VERIFICATION,
    EXECUTION_STATES.CONVERGED,
    EXECUTION_STATES.QUALITY_BELOW_TARGET,
    EXECUTION_STATES.PARTIALLY_COMPLETE,
    EXECUTION_STATES.BUDGET_EXHAUSTED,
    EXECUTION_STATES.BLOCKED,
    EXECUTION_STATES.REGRESSION_HALTED,
    EXECUTION_STATES.RECOVERY,
  ]),
  [EXECUTION_STATES.REFINEMENT]: Object.freeze([
    EXECUTION_STATES.BUILDING,
    EXECUTION_STATES.BROWSER_INSPECTION,
    EXECUTION_STATES.VERIFICATION,
    EXECUTION_STATES.RECOVERY,
    EXECUTION_STATES.BLOCKED,
    EXECUTION_STATES.BUDGET_EXHAUSTED,
    EXECUTION_STATES.REGRESSION_HALTED,
    EXECUTION_STATES.PARTIALLY_COMPLETE,
  ]),
  [EXECUTION_STATES.VERIFICATION]: Object.freeze([
    EXECUTION_STATES.CONVERGED,
    EXECUTION_STATES.CRITIQUE_PENDING,
    EXECUTION_STATES.REFINEMENT,
    EXECUTION_STATES.QUALITY_BELOW_TARGET,
    EXECUTION_STATES.PARTIALLY_COMPLETE,
    EXECUTION_STATES.BUDGET_EXHAUSTED,
    EXECUTION_STATES.BLOCKED,
    EXECUTION_STATES.REGRESSION_HALTED,
    EXECUTION_STATES.RECOVERY,
  ]),
  [EXECUTION_STATES.RECOVERY]: Object.freeze([
    EXECUTION_STATES.PLANNING,
    EXECUTION_STATES.BUILDING,
    EXECUTION_STATES.BROWSER_INSPECTION,
    EXECUTION_STATES.CRITIQUE_PENDING,
    EXECUTION_STATES.REFINEMENT,
    EXECUTION_STATES.VERIFICATION,
    EXECUTION_STATES.BLOCKED,
    EXECUTION_STATES.PARTIALLY_COMPLETE,
    EXECUTION_STATES.QUALITY_BELOW_TARGET,
    EXECUTION_STATES.BUDGET_EXHAUSTED,
    EXECUTION_STATES.REGRESSION_HALTED,
  ]),
  [EXECUTION_STATES.BLOCKED]: Object.freeze([
    EXECUTION_STATES.RECOVERY,
    EXECUTION_STATES.PLANNING,
    EXECUTION_STATES.BUILDING,
    EXECUTION_STATES.BROWSER_INSPECTION,
    EXECUTION_STATES.CRITIQUE_PENDING,
    EXECUTION_STATES.REFINEMENT,
    EXECUTION_STATES.VERIFICATION,
    EXECUTION_STATES.PARTIALLY_COMPLETE,
    EXECUTION_STATES.QUALITY_BELOW_TARGET,
    EXECUTION_STATES.BUDGET_EXHAUSTED,
    EXECUTION_STATES.REGRESSION_HALTED,
  ]),
  [EXECUTION_STATES.CONVERGED]: Object.freeze([]),
  [EXECUTION_STATES.PARTIALLY_COMPLETE]: Object.freeze([]),
  [EXECUTION_STATES.QUALITY_BELOW_TARGET]: Object.freeze([]),
  [EXECUTION_STATES.BUDGET_EXHAUSTED]: Object.freeze([]),
  [EXECUTION_STATES.REGRESSION_HALTED]: Object.freeze([]),
});

/**
 * Return true if `state` is one of the 14 canonical execution states.
 * @param {unknown} state
 * @returns {boolean}
 */
export function isValidExecutionState(state) {
  return typeof state === "string" && EXECUTION_STATE_SET.has(state);
}

/**
 * Return true if `state` is a terminal execution state.
 * @param {unknown} state
 * @returns {boolean}
 */
export function isTerminalExecutionState(state) {
  return typeof state === "string" && TERMINAL_STATE_SET.has(state);
}

/**
 * Return the list of valid target states reachable from `fromState`.
 * @param {string} fromState
 * @returns {string[]}
 */
export function getAllowedTransitions(fromState) {
  if (!isValidExecutionState(fromState)) {
    return [];
  }
  return [...ALLOWED_EXECUTION_TRANSITIONS[fromState]];
}

/**
 * Validate a state transition strictly, throwing an understandable FormforgeError on failure.
 * @param {string} fromState
 * @param {string} toState
 */
export function assertValidExecutionTransition(fromState, toState) {
  if (!isValidExecutionState(fromState)) {
    throw new FormforgeError(
      `Invalid source execution state "${String(fromState)}". Expected one of: ${EXECUTION_STATE_LIST.join(", ")}.`,
      "INVALID_STATE_TRANSITION",
      EXIT_CODES.CHECK_FAILED,
      { fromState, toState, allowedTransitions: [] },
    );
  }
  if (!isValidExecutionState(toState)) {
    throw new FormforgeError(
      `Invalid target execution state "${String(toState)}". Expected one of: ${EXECUTION_STATE_LIST.join(", ")}.`,
      "INVALID_STATE_TRANSITION",
      EXIT_CODES.CHECK_FAILED,
      { fromState, toState, allowedTransitions: getAllowedTransitions(fromState) },
    );
  }

  const allowed = ALLOWED_EXECUTION_TRANSITIONS[fromState];
  if (!allowed.includes(toState)) {
    const suffix = isTerminalExecutionState(fromState)
      ? `"${fromState}" is a terminal execution state and cannot transition further.`
      : `Allowed transitions from "${fromState}": ${allowed.join(", ")}.`;
    throw new FormforgeError(
      `Invalid execution state transition: ${fromState} -> ${toState}. ${suffix}`,
      "INVALID_STATE_TRANSITION",
      EXIT_CODES.CHECK_FAILED,
      {
        fromState,
        toState,
        terminal: isTerminalExecutionState(fromState),
        allowedTransitions: [...allowed],
      },
    );
  }
}

/**
 * Produce a new session object transitioned cleanly to `toState` with an appended history record.
 * Does NOT mutate the input session object.
 *
 * @param {Record<string, any>} session
 * @param {string} toState
 * @param {{ reason?: string | null, actor?: string, metadata?: Record<string, any> | null, at?: string }} [options]
 */
export function transitionExecutionState(
  session,
  toState,
  { reason = null, actor = "controller", metadata = null, at = new Date().toISOString() } = {},
) {
  if (!session || typeof session !== "object" || Array.isArray(session)) {
    throw badArgs("transitionExecutionState requires a session object");
  }
  const fromState = session.state;
  assertValidExecutionTransition(fromState, toState);

  const entry = {
    fromState,
    toState,
    actor: typeof actor === "string" && actor.trim() ? actor.trim() : "controller",
    reason: typeof reason === "string" && reason.trim() ? reason.trim() : null,
    at,
    ...(metadata && typeof metadata === "object" && !Array.isArray(metadata) ? { metadata } : {}),
  };

  const prevHistory = Array.isArray(session.stateHistory) ? session.stateHistory : [];
  return {
    ...session,
    state: toState,
    updatedAt: at,
    stateHistory: [...prevHistory, entry],
  };
}
