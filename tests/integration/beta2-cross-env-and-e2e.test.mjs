/**
 * Formforge v6.0.0-rc.1 cross-environment compatibility & end-to-end workflow tests.
 *
 * Clearly scopes platform coverage to the current Linux host + Node runtime.
 * macOS, Windows, and untested Node LTS lines remain UNVERIFIED.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { routeTask } from "../../skills/formforge/scripts/lib/route/classifier.mjs";
import { initExecutionSession } from "../../skills/formforge/scripts/lib/handoff/session.mjs";
import { evaluateAdaptiveCycle } from "../../skills/formforge/scripts/lib/handoff/controller.mjs";
import { runInstallSmoke } from "../../tools/install-smoke.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../..");
const FF_BIN = path.join(REPO_ROOT, "skills/formforge/scripts/ff.mjs");

function makeTempDir(prefix = "ff-beta2-e2e-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function runFf(args, cwd = REPO_ROOT) {
  const res = spawnSync(process.execPath, [FF_BIN, ...args], {
    cwd,
    encoding: "utf8",
    timeout: 15_000,
  });
  let parsed = null;
  try {
    parsed = JSON.parse(res.stdout);
  } catch {
    parsed = null;
  }
  return { status: res.status, stdout: res.stdout, stderr: res.stderr, envelope: parsed };
}

test("symlink invocation from unrelated cwd and doctor work cleanly without optional deps", () => {
  const tmp = makeTempDir();
  const linkPath = path.join(tmp, "ff-link.mjs");
  try {
    fs.symlinkSync(FF_BIN, linkPath);
    const verRes = spawnSync(process.execPath, [linkPath, "--version"], { cwd: tmp, encoding: "utf8" });
    assert.equal(verRes.status, 0);
    const verEnv = JSON.parse(verRes.stdout);
    assert.equal(verEnv.data.version, "6.0.0-rc.1");

    const docRes = runFf(["doctor", "--project", tmp], tmp);
    assert.equal(docRes.status, 0);
    assert.equal(docRes.envelope.ok, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("read-only / permission-denied project directory fails gracefully with actionable error", () => {
  if (process.platform === "win32" || (typeof process.getuid === "function" && process.getuid() === 0)) {
    return;
  }
  const tmp = makeTempDir();
  try {
    fs.chmodSync(tmp, 0o555);
    assert.throws(
      () =>
        initExecutionSession({
          projectDir: tmp,
          taskId: "ro-test",
          intent: "Try writing to readonly dir",
          scope: "incremental",
          scopedFiles: ["index.html"],
          executionMode: "simulated-test",
        }),
      (err) => err.code === "EACCES" || /permission/i.test(err.message),
    );
  } finally {
    fs.chmodSync(tmp, 0o755);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("invalid CLI config / flags return structured BAD_ARGS exit 2", () => {
  const badFlag = runFf(["route", "--definitely-invalid-flag"]);
  assert.equal(badFlag.status, 2);
  assert.equal(badFlag.envelope.ok, false);
  assert.equal(badFlag.envelope.data.error.code, "BAD_ARGS");

  const missingDir = runFf(["verify", "--dir", "/nonexistent/formforge-dir-xyz"]);
  assert.equal(missingDir.envelope.ok, false);
  assert.ok([2, 3].includes(missingDir.status));
});

test("end-to-end routing and adaptive execution cover greenfield, incremental edit, plateau, and regression halt", () => {
  const greenfield = routeTask({ intent: "Build a brand new SaaS landing page with pricing and docs", projectDir: REPO_ROOT });
  assert.ok(["greenfield", "standard-site", "multi-page"].includes(greenfield.scope.id));

  const smallEdit = routeTask({ intent: "Fix the padding typo on the footer button", projectDir: REPO_ROOT });
  assert.ok(["incremental", "polish", "bugfix"].includes(smallEdit.scope.id));

  const tmp = makeTempDir();
  try {
    const { session } = initExecutionSession({
      projectDir: tmp,
      taskId: "e2e-plateau",
      intent: "Refine pricing layout",
      scope: "standard-site",
      budgetProfile: "standard-site",
      scopedFiles: ["styles.css"],
      executionMode: "simulated-test",
    });

    // Diminishing returns / plateau after consecutive unchanged cycles
    let cur = { ...session, cycleHistory: [] };
    let lastEval = null;
    for (let i = 0; i < 3; i += 1) {
      lastEval = evaluateAdaptiveCycle({
        session: cur,
        cycleInput: {
          dimensions: { visualHierarchy: "UNCHANGED", typography: "UNCHANGED", layoutComposition: "UNCHANGED" },
          resolvedIssueIds: [],
          criticAssessment: { actor: "critic", independentVerificationPerformed: true, qualityTargetMet: false },
        },
      });
      cur = { ...cur, cycleHistory: [...cur.cycleHistory, lastEval.cycleRecord] };
    }
    assert.equal(lastEval.decision, "DIMINISHING_RETURNS");

    // Regression halt
    const regEval = evaluateAdaptiveCycle({
      session,
      cycleInput: {
        dimensions: { accessibility: "REGRESSED", responsiveBehavior: "REGRESSED" },
        resolvedIssueIds: [],
        criticAssessment: { actor: "critic", independentVerificationPerformed: true, qualityTargetMet: false },
      },
    });
    assert.equal(regEval.decision, "REGRESSION_DETECTED");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("clean isolated tarball install preserves immutability on current platform", async () => {
  const smoke = await runInstallSmoke();
  assert.equal(smoke.ok, true);
  assert.equal(smoke.version, "6.0.0-rc.1");
  assert.equal(smoke.immutable, true);
});
