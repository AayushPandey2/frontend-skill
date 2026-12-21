import test from "node:test";
import assert from "node:assert/strict";
import { validateSchema } from "../../skills/formforge/scripts/lib/core/schema.mjs";
import {
  assertValidIssueTransition,
  enqueueCriticIssue,
  recordBuilderResponse,
  recordCriticVerification,
  validateBuilderResponse,
  validateCriticReport,
  validateHandoffMessageEnvelope,
} from "../../skills/formforge/scripts/lib/handoff/queue.mjs";

function validReport(overrides = {}) {
  return {
    issueId: "ISS-101",
    taskId: "task-contract",
    route: "/pricing",
    viewport: { width: 390, height: 844 },
    category: "layout",
    severity: "CRITICAL",
    evidence: [".formforge/evidence/pricing-390.png"],
    observed: "Pricing cards overflow horizontally by 32px on mobile",
    expected: "Zero horizontal overflow at 390x844",
    whyItMatters: "CTA button is pushed off-screen on mobile",
    suggestedCorrection: "Switch card grid to minmax(0, 1fr) single column below 768px",
    verificationProcedure: "Reload /pricing at 390x844 and assert scrollWidth <= clientWidth",
    relatedIssueIds: [],
    confidence: 0.95,
    ...overrides,
  };
}

test("rejects malformed critic reports, missing fields, and mismatched taskId", () => {
  const missing = validateCriticReport({ issueId: "ISS-1" }, { expectedTaskId: "task-contract" });
  assert.equal(missing.valid, false);
  assert.ok(missing.errors.some((e) => e.code === "MISSING_TASK_ID"));
  assert.ok(missing.errors.some((e) => e.code === "MISSING_EVIDENCE"));
  assert.ok(missing.errors.some((e) => e.code === "MISSING_WHY_IT_MATTERS"));
  assert.ok(missing.errors.some((e) => e.code === "MISSING_VERIFICATION_PROCEDURE"));

  const mismatch = validateCriticReport(validReport({ taskId: "wrong-task" }), { expectedTaskId: "task-contract" });
  assert.equal(mismatch.valid, false);
  assert.ok(mismatch.errors.some((e) => e.code === "TASK_ID_MISMATCH"));

  const valid = validateCriticReport(validReport(), { expectedTaskId: "task-contract" });
  assert.equal(valid.valid, true);
  assert.equal(validateSchema("issue", valid.normalized).valid, true);
});

test("rejects malformed builder responses and invalid dispositions", () => {
  const bad = validateBuilderResponse(
    { taskId: "wrong", issueId: "ISS-101", disposition: "DONE", filesChanged: "src/a.css", summary: "" },
    { expectedTaskId: "task-contract" },
  );
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.some((e) => e.code === "TASK_ID_MISMATCH"));
  assert.ok(bad.errors.some((e) => e.code === "INVALID_DISPOSITION"));
  assert.ok(bad.errors.some((e) => e.code === "INVALID_FILES_CHANGED"));
});

test("enforces role boundaries and prevents builder self-certification", () => {
  assert.throws(
    () => assertValidIssueTransition("READY_FOR_REVIEW", "VERIFIED_RESOLVED", { actor: "builder" }),
    (err) => err.code === "ROLE_VIOLATION_SELF_CERTIFICATION",
  );

  let issues = enqueueCriticIssue([], validReport(), { expectedTaskId: "task-contract" }).issues;

  // Critic cannot submit builder responses
  assert.throws(
    () =>
      recordBuilderResponse(
        issues,
        {
          taskId: "task-contract",
          issueId: "ISS-101",
          disposition: "FIXED",
          filesChanged: ["src/pricing.css"],
          summary: "Fixed grid",
          verificationPerformed: "local check",
        },
        { expectedTaskId: "task-contract", actor: "critic" },
      ),
    (err) => err.code === "ROLE_VIOLATION",
  );

  // Builder response moves issue ONLY to READY_FOR_REVIEW
  issues = recordBuilderResponse(
    issues,
    {
      taskId: "task-contract",
      issueId: "ISS-101",
      disposition: "FIXED",
      filesChanged: ["src/pricing.css"],
      summary: "Switched grid to single column on mobile",
      verificationPerformed: "Checked CSS media query",
      remainingConcerns: null,
    },
    { expectedTaskId: "task-contract", actor: "builder" },
  ).issues;
  assert.equal(issues[0].lifecycleState, "READY_FOR_REVIEW");

  // Builder cannot run critic verification
  assert.throws(
    () =>
      recordCriticVerification(
        issues,
        { taskId: "task-contract", issueId: "ISS-101", verdict: "VERIFIED_RESOLVED", evidence: ["shot.png"] },
        { expectedTaskId: "task-contract", actor: "builder" },
      ),
    (err) => err.code === "ROLE_VIOLATION_SELF_CERTIFICATION",
  );

  // Critic verification without evidence is rejected
  assert.throws(
    () =>
      recordCriticVerification(
        issues,
        { taskId: "task-contract", issueId: "ISS-101", verdict: "VERIFIED_RESOLVED", evidence: [] },
        { expectedTaskId: "task-contract", actor: "critic" },
      ),
    (err) => err.code === "MISSING_EVIDENCE",
  );

  // Independent critic verification succeeds
  issues = recordCriticVerification(
    issues,
    { taskId: "task-contract", issueId: "ISS-101", verdict: "VERIFIED_RESOLVED", evidence: ["after-390.png"] },
    { expectedTaskId: "task-contract", actor: "critic" },
  ).issues;
  assert.equal(issues[0].lifecycleState, "VERIFIED_RESOLVED");
  assert.equal(issues[0].history.length >= 4, true);
});

test("validates handoff-message envelope and preserves alpha.5/alpha.6 issue.schema.json compatibility", () => {
  const envOk = validateHandoffMessageEnvelope({
    schemaVersion: "1.0.0",
    messageType: "CRITIC_REPORT",
    taskId: "task-contract",
    actor: "critic",
    createdAt: "2026-12-20T12:00:00.000Z",
    payload: validReport(),
  });
  assert.equal(envOk.valid, true);

  // Legacy alpha.5/alpha.6 minimal issue record MUST still pass issue.schema.json
  const legacyIssue = {
    id: "legacy-1",
    ruleId: "a11y.contrast",
    category: "contrast",
    severity: "MAJOR",
    status: "CONFIRMED",
    route: "/",
    expected: "Contrast >= 4.5:1",
    observed: "Contrast 3.1:1",
    criticalRequirement: true,
  };
  assert.equal(validateSchema("issue", legacyIssue).valid, true);
});
