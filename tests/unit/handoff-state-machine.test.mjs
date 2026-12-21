import test from "node:test";
import assert from "node:assert/strict";
import {
  EXECUTION_STATES,
  EXECUTION_STATE_LIST,
  TERMINAL_EXECUTION_STATES,
  ALLOWED_EXECUTION_TRANSITIONS,
  isValidExecutionState,
  isTerminalExecutionState,
  getAllowedTransitions,
  assertValidExecutionTransition,
  transitionExecutionState,
} from "../../skills/formforge/scripts/lib/handoff/state-machine.mjs";
import {
  enqueueCriticIssue,
  recordBuilderResponse,
  recordCriticVerification,
} from "../../skills/formforge/scripts/lib/handoff/queue.mjs";

function makeCriticReport(overrides = {}) {
  return {
    issueId: "ISS-001",
    taskId: "task-sm",
    route: "/",
    viewport: { width: 1440, height: 900 },
    category: "typography",
    severity: "MAJOR",
    evidence: ["evidence/hero-1440.png"],
    observed: "Headline line-height clips descenders",
    expected: "Headline renders cleanly with >= 1.15 line-height",
    whyItMatters: "Readability suffers at desktop display size",
    suggestedCorrection: "Increase h1 line-height from 1.0 to 1.15",
    verificationProcedure: "Inspect computed style and screenshot at 1440x900",
    relatedIssueIds: [],
    confidence: 0.9,
    ...overrides,
  };
}

test("defines all 14 canonical execution states and explicit transition table", () => {
  assert.equal(EXECUTION_STATE_LIST.length, 14);
  for (const state of [
    "INITIALIZING",
    "PLANNING",
    "BUILDING",
    "BROWSER_INSPECTION",
    "CRITIQUE_PENDING",
    "REFINEMENT",
    "VERIFICATION",
    "RECOVERY",
    "CONVERGED",
    "PARTIALLY_COMPLETE",
    "QUALITY_BELOW_TARGET",
    "BUDGET_EXHAUSTED",
    "BLOCKED",
    "REGRESSION_HALTED",
  ]) {
    assert.equal(isValidExecutionState(state), true);
    assert.ok(Array.isArray(ALLOWED_EXECUTION_TRANSITIONS[state]));
  }
  assert.equal(isValidExecutionState("UNKNOWN_STATE"), false);
  assert.equal(TERMINAL_EXECUTION_STATES.length, 5);
  for (const term of TERMINAL_EXECUTION_STATES) {
    assert.equal(isTerminalExecutionState(term), true);
    assert.deepEqual(getAllowedTransitions(term), []);
  }
});

test("allows valid lifecycle and recovery transitions and appends immutable stateHistory", () => {
  let session = { state: EXECUTION_STATES.INITIALIZING, stateHistory: [] };
  session = transitionExecutionState(session, EXECUTION_STATES.PLANNING, { actor: "controller", reason: "Start plan" });
  session = transitionExecutionState(session, EXECUTION_STATES.BUILDING, { actor: "builder" });
  session = transitionExecutionState(session, EXECUTION_STATES.BROWSER_INSPECTION, { actor: "critic" });
  session = transitionExecutionState(session, EXECUTION_STATES.CRITIQUE_PENDING, { actor: "critic" });
  session = transitionExecutionState(session, EXECUTION_STATES.RECOVERY, { actor: "controller", reason: "Crash recovery" });
  session = transitionExecutionState(session, EXECUTION_STATES.REFINEMENT, { actor: "builder" });
  session = transitionExecutionState(session, EXECUTION_STATES.VERIFICATION, { actor: "critic" });
  session = transitionExecutionState(session, EXECUTION_STATES.CONVERGED, { actor: "critic", reason: "Verified clean" });

  assert.equal(session.state, EXECUTION_STATES.CONVERGED);
  assert.equal(session.stateHistory.length, 8);
  assert.equal(session.stateHistory[0].fromState, EXECUTION_STATES.INITIALIZING);
  assert.equal(session.stateHistory[7].toState, EXECUTION_STATES.CONVERGED);
});

test("supports direct-focused fast path INITIALIZING -> BUILDING -> VERIFICATION", () => {
  let session = { state: EXECUTION_STATES.INITIALIZING, stateHistory: [] };
  session = transitionExecutionState(session, EXECUTION_STATES.BUILDING);
  session = transitionExecutionState(session, EXECUTION_STATES.VERIFICATION);
  session = transitionExecutionState(session, EXECUTION_STATES.CONVERGED);
  assert.equal(session.state, EXECUTION_STATES.CONVERGED);
});

test("rejects invalid transitions and terminal state exits without mutating session", () => {
  const original = { state: EXECUTION_STATES.INITIALIZING, stateHistory: [] };
  assert.throws(
    () => transitionExecutionState(original, EXECUTION_STATES.CONVERGED),
    (err) => err.code === "INVALID_STATE_TRANSITION" && /INITIALIZING -> CONVERGED/.test(err.message),
  );
  assert.equal(original.state, EXECUTION_STATES.INITIALIZING);
  assert.equal(original.stateHistory.length, 0);

  for (const term of TERMINAL_EXECUTION_STATES) {
    assert.throws(
      () => assertValidExecutionTransition(term, EXECUTION_STATES.BUILDING),
      (err) => err.code === "INVALID_STATE_TRANSITION" && /terminal/i.test(err.message),
    );
  }
  assert.throws(
    () => assertValidExecutionTransition("NOPE", EXECUTION_STATES.BUILDING),
    (err) => err.code === "INVALID_STATE_TRANSITION",
  );
  assert.throws(
    () => assertValidExecutionTransition(EXECUTION_STATES.BUILDING, "NOPE"),
    (err) => err.code === "INVALID_STATE_TRANSITION",
  );
});

test("handles duplicate issue creation and reopening verified-resolved issues", () => {
  let issues = [];
  const first = enqueueCriticIssue(issues, makeCriticReport(), { expectedTaskId: "task-sm" });
  assert.equal(first.action, "CREATED");
  assert.equal(first.issues.length, 1);
  issues = first.issues;

  // Same underlying fingerprint with different ID merges instead of duplicating
  const dup = enqueueCriticIssue(
    issues,
    makeCriticReport({ issueId: "ISS-DUP", evidence: ["evidence/hero-1440-2.png"] }),
    { expectedTaskId: "task-sm" },
  );
  assert.equal(dup.action, "DEDUPLICATED");
  assert.equal(dup.deduplicated, true);
  assert.equal(dup.issues.length, 1);
  assert.equal(dup.issue.recurrenceCount, 2);
  assert.equal(dup.issue.evidence.length, 2);
  issues = dup.issues;

  // Builder fix -> READY_FOR_REVIEW -> Critic VERIFIED_RESOLVED
  const resp = recordBuilderResponse(issues, {
    taskId: "task-sm",
    issueId: "ISS-001",
    disposition: "FIXED",
    filesChanged: ["src/styles.css"],
    summary: "Set line-height to 1.15",
    verificationPerformed: "Inspected rendered DOM",
    remainingConcerns: null,
  });
  issues = resp.issues;

  const verified = recordCriticVerification(issues, {
    taskId: "task-sm",
    issueId: "ISS-001",
    verdict: "VERIFIED_RESOLVED",
    evidence: ["evidence/hero-1440-fixed.png"],
    summary: "Verified clean descenders",
  });
  issues = verified.issues;
  assert.equal(issues[0].lifecycleState, "VERIFIED_RESOLVED");

  // Reappearing issue transitions VERIFIED_RESOLVED -> REOPENED
  const reopened = enqueueCriticIssue(
    issues,
    makeCriticReport({ issueId: "ISS-001", evidence: ["evidence/hero-regression.png"] }),
    { expectedTaskId: "task-sm" },
  );
  assert.equal(reopened.action, "REOPENED");
  assert.equal(reopened.reappeared, true);
  assert.equal(reopened.issue.lifecycleState, "REOPENED");
  assert.equal(reopened.issue.reopenCount, 1);
});
