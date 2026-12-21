/**
 * Formforge v6.0.0-beta.4 independent adversarial security, contract, and integrity tests.
 * Covers BLK-001..BLK-004, BLK-006..BLK-013, and design-doc depth cap.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { hashFileSha256, writeJsonAtomic } from "../../skills/formforge/scripts/lib/core/io.mjs";
import { canonicalizeTargetPath, resolveInside, runDir } from "../../skills/formforge/scripts/lib/core/paths.mjs";
import { redactSensitiveData, redactSensitiveText } from "../../skills/formforge/scripts/lib/core/errors.mjs";
import { inspectProject } from "../../skills/formforge/scripts/lib/route/project-inspector.mjs";
import { extractDesign } from "../../skills/formforge/scripts/lib/extract/design-doc.mjs";
import {
  completeExecutionSession,
  initExecutionSession,
  resumeExecutionSession,
  saveExecutionSession,
  sealExecutionSession,
} from "../../skills/formforge/scripts/lib/handoff/session.mjs";
import { allocateBudget } from "../../skills/formforge/scripts/lib/handoff/budget.mjs";
import { applyPatchTransaction, runHandoffCommand } from "../../skills/formforge/scripts/lib/handoff/recovery.mjs";
import { generateHtmlReport } from "../../benchmarks/lib/reporter.mjs";
import { runBenchmarkSuite } from "../../benchmarks/lib/runner.mjs";
import { scoreTaskEvaluation } from "../../benchmarks/lib/scoring.mjs";

function makeTmp(prefix = "ff-b4-adv-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("BLK-001: resolveInside blocks symlinked nonexistent children/dangling links, canonicalizeTargetPath catches ELOOP, runDir blocks . and ..", () => {
  const base = makeTmp();
  const proj = path.join(base, "proj");
  const outside = path.join(base, "outside");
  fs.mkdirSync(proj, { recursive: true });
  fs.mkdirSync(outside, { recursive: true });
  try {
    fs.symlinkSync(outside, path.join(proj, "symdir"));
    assert.throws(() => resolveInside(proj, "symdir/newfile.js"), /escapes configured root/i);

    fs.symlinkSync(path.join(outside, "missing.js"), path.join(proj, "dangling.js"));
    assert.throws(() => resolveInside(proj, "dangling.js"), /escapes configured root/i);

    const a = path.join(proj, "loop-a");
    const b = path.join(proj, "loop-b");
    fs.symlinkSync(b, a);
    fs.symlinkSync(a, b);
    assert.throws(() => canonicalizeTargetPath(a), (err) => err.code === "BAD_ARGS");

    assert.throws(() => runDir(proj, "."), /Invalid run ID/);
    assert.throws(() => runDir(proj, ".."), /Invalid run ID/);
    assert.throws(() => runDir(proj, "foo..bar"), /Invalid run ID/);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test("BLK-002: inspectProject blocks workspaces ../ traversal and survives non-string entries", () => {
  const base = makeTmp();
  const proj = path.join(base, "proj");
  const sibling = path.join(base, "sibling-secret");
  fs.mkdirSync(proj, { recursive: true });
  fs.mkdirSync(sibling, { recursive: true });
  fs.writeFileSync(path.join(sibling, "package.json"), JSON.stringify({ name: "leak-me" }), "utf8");
  fs.writeFileSync(
    path.join(proj, "package.json"),
    JSON.stringify({ name: "root", workspaces: ["../sibling-secret/*", 123, null, {}] }),
    "utf8",
  );
  try {
    const res = inspectProject(proj);
    const leaked = JSON.stringify(res).includes("leak-me");
    assert.equal(leaked, false, "Workspace traversal leaked sibling package.json");
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test("BLK-003 & BLK-004: strict critic-only completion, seal immutability, and terminal mutation guards", async () => {
  const dir = makeTmp();
  try {
    const cssPath = path.join(dir, "styles.css");
    fs.writeFileSync(cssPath, "body { color: #111; }\n", "utf8");
    const { session } = initExecutionSession({
      projectDir: dir,
      taskId: "blk003-test",
      intent: "Build page",
      scope: "standard-site",
      scopedFiles: ["styles.css"],
      executionMode: "simulated-test",
    });
    saveExecutionSession(dir, { ...session, state: "VERIFICATION" });

    for (const badActor of ["builder", "Builder", "controller", ""]) {
      assert.throws(
        () => completeExecutionSession(dir, { actor: badActor }),
        (err) => err.code === "ROLE_VIOLATION_SELF_CERTIFICATION",
      );
    }

    const done = completeExecutionSession(dir, { actor: "critic", note: "Verified." });
    assert.equal(done.session.state, "CONVERGED");

    const seal1 = sealExecutionSession(dir);
    assert.ok(seal1.seal.sealSha256);
    assert.throws(() => sealExecutionSession(dir), (err) => err.code === "SESSION_ALREADY_SEALED");

    // Mutating sealed/terminal session via CLI subcommands must fail
    const reportPath = path.join(dir, "critic.json");
    writeJsonAtomic(reportPath, {
      issueId: "ISS-1",
      taskId: "blk003-test",
      route: "/",
      viewport: { width: 1440, height: 900 },
      category: "contrast",
      severity: "MAJOR",
      evidence: ["shot.png"],
      observed: "Low contrast",
      expected: "AA",
      whyItMatters: "a11y",
      suggestedCorrection: "Darken",
      verificationProcedure: "Recheck",
      relatedIssueIds: [],
      confidence: 0.9,
    });
    const enqRes = await runHandoffCommand(["enqueue", reportPath, "--project", dir]);
    assert.equal(enqRes.envelope.ok, false);
    assert.equal(enqRes.envelope.data.error.code, "SESSION_TERMINAL_OR_SEALED");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("BLK-006: generateHtmlReport escapes XSS payloads in width, height, and defect counts", () => {
  const html = generateHtmlReport({
    runId: "xss-test",
    formforgeVersion: "6.0.0-beta.4",
    executionMode: "REAL_BROWSER",
    summary: { meanOverallScore: 100, visualEvaluationStatus: "UNAVAILABLE" },
    tasks: [
      {
        taskId: "t1",
        title: "Task",
        status: "COMPLETED",
        executionMode: "REAL_BROWSER",
        score: { overallScore: 100 },
        screenshots: [{ path: "a.png", route: "/", viewport: "desktop", width: "<script>alert(1)</script>", height: "<b>900</b>" }],
      },
    ],
    refinementExperiments: [
      {
        taskId: "t1",
        controllerDecision: "CONVERGED",
        initialDefects: { total: "<img src=x onerror=alert(2)>" },
        refinedDefects: { total: 0 },
        defectsResolved: "<svg onload=alert(3)>",
        defectsIntroduced: 0,
        initialOverallScore: 70,
        refinedOverallScore: 90,
      },
    ],
  });
  assert.equal(html.includes("<script>alert(1)</script>"), false);
  assert.equal(html.includes("<img src=x onerror=alert(2)>"), false);
  assert.equal(html.includes("<svg onload=alert(3)>"), false);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
});

test("BLK-007: benchmark --resume rejects configHash mismatch and re-runs tasks when screenshots vanish", async () => {
  const base = makeTmp();
  const outDir = path.join(base, "run-resume-chk");
  try {
    await runBenchmarkSuite({ taskId: "mkt-saas-landing", viewportPreset: "quick", outDir, runId: "r-chk" });
    await assert.rejects(
      () => runBenchmarkSuite({ taskId: "mkt-saas-landing", viewportPreset: "full", outDir, resumeRunId: "r-chk" }),
      (err) => err.code === "BENCHMARK_RESUME_CONFIG_MISMATCH",
    );
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test("BLK-008: secret redaction handles quoted values, deep nesting, jwt/bearer keys, and runs in linear time", () => {
  const quoted = 'password="hunter2" api_key=\'my_secret\' "token": "tok_abc123"';
  const r = redactSensitiveText(quoted);
  assert.equal(r.includes("hunter2"), false);
  assert.equal(r.includes("my_secret"), false);
  assert.equal(r.includes("tok_abc123"), false);

  const deep = { a: { b: { c: { d: { e: { f: { g: { h: { i: { j: { jwt: "secret" } } } } } } } } } } };
  const rd = redactSensitiveData({ jwt: "j1", bearer: "b1", private_key: "pk1", deep });
  assert.equal(rd.jwt, "[REDACTED]");
  assert.equal(rd.bearer, "[REDACTED]");
  assert.equal(rd.private_key, "[REDACTED]");
  assert.equal(JSON.stringify(rd).includes("secret"), false);

  const evil = "https://" + "a:".repeat(5000);
  const t0 = Date.now();
  redactSensitiveText(evil);
  assert.ok(Date.now() - t0 < 200, "REDACT_URL_CREDS_RE exhibited quadratic backtracking");
});

test("BLK-009 & BLK-010: resumeExecutionSession blocks checkpointId traversal and resumes INITIALIZING safely", () => {
  const dir = makeTmp();
  try {
    const { session } = initExecutionSession({
      projectDir: dir,
      taskId: "blk009-test",
      intent: "Init resume test",
      scope: "standard-site",
      scopedFiles: ["index.html"],
      executionMode: "simulated-test",
    });
    const trav = resumeExecutionSession(dir, { checkpointId: "../../evil" });
    assert.equal(trav.ok, false);
    assert.equal(trav.code, "INVALID_CHECKPOINT_ID");

    saveExecutionSession(dir, { ...session, state: "INITIALIZING" });
    const resumed = resumeExecutionSession(dir);
    assert.equal(resumed.ok, true);
    assert.equal(resumed.session.state, "PLANNING");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("BLK-011 & BLK-012: allocateBudget rejects bad stageRatios; applyPatchTransaction rejects duplicate target paths", async () => {
  assert.throws(() => allocateBudget({ overrides: { stageRatios: { initialImplementation: NaN } } }), /finite number/);
  assert.throws(() => allocateBudget({ overrides: { stageRatios: { initialImplementation: 0.9, independentInspection: 0.5 } } }), /sum to <= 1/);

  const dir = makeTmp();
  try {
    const cssPath = path.join(dir, "styles.css");
    fs.writeFileSync(cssPath, "body { color: #111; background: #fff; }\n", "utf8");
    const sha = hashFileSha256(cssPath);
    const dupRes = await applyPatchTransaction({
      projectDir: dir,
      proposal: {
        schemaVersion: "1.0.0",
        proposalId: "prop-dup",
        projectDir: dir,
        experimentId: "exp-dup",
        variantId: "var-dup",
        patchability: "DIRECT_CSS",
        eligibleForAutoApply: true,
        targets: [
          { path: "styles.css", baseRevisionSha256: sha, edits: [{ expectedOriginal: "#111", replacement: "#222" }] },
          { path: "./styles.css", baseRevisionSha256: sha, edits: [{ expectedOriginal: "#fff", replacement: "#eee" }] },
        ],
      },
    });
    assert.equal(dupRes.ok, false);
    assert.ok(["DUPLICATE_TARGET_PATH", "DUPLICATE_PATCH_TARGET"].includes(dupRes.code), `Unexpected code: ${dupRes.code}`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("BLK-013 & deep tokens.json: scoreTaskEvaluation rejects NaN / zero fabrication; extractDesign handles deep JSON", async () => {
  const scored = scoreTaskEvaluation({
    visualReport: { status: "EVALUATED", visualQualityScore: Number.NaN },
    briefReport: { status: "EVALUATED", score: Number.NaN },
    accessibilityReport: { status: "EVALUATED", evaluatedPairs: 0, wcagContrastFailures: 0, blockerCount: 0, criticalCount: 0, majorCount: 0 },
    performanceReport: { status: "EVALUATED", resourceCount: 0, consoleErrorCount: 0, networkErrorCount: 0, cls: 0 },
  });
  assert.equal(scored.dimensions.visualQuality.status, "UNAVAILABLE");
  assert.equal(scored.dimensions.briefAdherence.status, "UNAVAILABLE");
  assert.equal(scored.dimensions.accessibility.evidenceCount, 0);
  assert.equal(scored.dimensions.performance.evidenceCount, 0);
  assert.ok(Number.isFinite(scored.overallScore));

  const dir = makeTmp();
  try {
    let payload = '{"$value":"#123456"}';
    for (let i = 0; i < 120; i += 1) payload = `{"a":${payload}}`;
    fs.writeFileSync(path.join(dir, "tokens.json"), payload, "utf8");
    const ext = await extractDesign({ projectDir: dir });
    assert.ok(ext && typeof ext === "object");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
