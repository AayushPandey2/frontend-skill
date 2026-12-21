import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { hashFileSha256 } from "../../skills/formforge/scripts/lib/core/io.mjs";
import { validateEnvelope } from "../../skills/formforge/scripts/lib/core/schema.mjs";
import { detectBrowser } from "../../skills/formforge/scripts/lib/doctor/env-check.mjs";
import { runCli } from "../../skills/formforge/scripts/ff.mjs";

function captureCli(argv) {
  let stdout = "";
  let stderr = "";
  return runCli(argv, {
    stdout: { write: (s) => { stdout += String(s); } },
    stderr: { write: (s) => { stderr += String(s); } },
  }).then((exitCode) => {
    const trimmed = stdout.trim();
    const env = trimmed.startsWith("{") ? JSON.parse(trimmed.split("\n")[0]) : null;
    if (env) {
      assert.equal(validateEnvelope(env).valid, true, `Invalid envelope for ${argv.join(" ")}`);
    }
    return { exitCode, stdout, stderr, env };
  });
}

function startStaticServer(rootDir) {
  const mime = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
  };
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqPath = (req.url || "/").split("?")[0];
      const rel = reqPath === "/" ? "index.html" : reqPath.replace(/^\/+/, "");
      const file = path.join(rootDir, rel);
      if (fs.existsSync(file) && fs.statSync(file).isFile()) {
        res.writeHead(200, { "Content-Type": mime[path.extname(file)] || "application/octet-stream" });
        fs.createReadStream(file).pipe(res);
      } else {
        res.writeHead(404);
        res.end("Not found");
      }
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

test("Alpha.7 E2E two-agent workflow: live Chromium verification + simulated Builder/Critic agents + recovery + convergence + seal", async () => {
  const browserAvailable = Boolean(detectBrowser()?.executablePath);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-alpha7-e2e-"));
  const { server, url } = await startStaticServer(tmpDir);

  try {
    // 1. Simulated Builder creates initial website with deliberate low-contrast body token
    fs.mkdirSync(path.join(tmpDir, "src"), { recursive: true });
    const cssPath = path.join(tmpDir, "src/styles.css");
    const initialCss = `:root {\n  --color-bg: #ffffff;\n  --color-ink: #9ca3af;\n}\nbody {\n  margin: 0;\n  font-family: system-ui, sans-serif;\n  background: var(--color-bg);\n  color: var(--color-ink);\n  padding: 24px;\n}\n`;
    fs.writeFileSync(cssPath, initialCss, "utf8");
    fs.writeFileSync(
      path.join(tmpDir, "index.html"),
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Alpha 7 Demo</title><link rel="stylesheet" href="/src/styles.css"></head><body><main><h1>Formforge Alpha 7</h1><p>Readable body text test paragraph.</p></main></body></html>\n`,
      "utf8",
    );

    const initSpecPath = path.join(tmpDir, "init-spec.json");
    fs.writeFileSync(
      initSpecPath,
      JSON.stringify({
        taskId: "task-alpha7-e2e",
        intent: "Build a crisp marketing landing page",
        scope: "greenfield",
        budgetProfile: "standard-site",
        requirements: ["WCAG 2.2 AA contrast", "Zero horizontal overflow"],
        scopedFiles: ["src/styles.css", "index.html"],
        runningApplication: { url },
        executionMode: "simulated-test",
        designDirection: "Clean Swiss editorial typography on light canvas",
      }),
      "utf8",
    );

    const initRes = await captureCli(["handoff", "init", "--input", initSpecPath, "--project", tmpDir]);
    assert.equal(initRes.exitCode, 0);
    assert.equal(initRes.env.data.executionMode, "simulated-test");
    assert.equal(initRes.env.data.workflowMode, "two-agent-adaptive");
    assert.equal(initRes.env.data.state, "PLANNING");

    // 2. Live Chromium verification (when browser is installed) or honest static fallback
    const verifyArgs = browserAvailable
      ? ["verify", "--url", url, "--project", tmpDir]
      : ["verify", "--static-only", "--project", tmpDir];
    const verifyBefore = await captureCli(verifyArgs);
    assert.ok(verifyBefore.exitCode === 0 || verifyBefore.exitCode === 1);
    const verifyBeforePayload =
      verifyBefore.env.offloaded && verifyBefore.env.artifactPath
        ? JSON.parse(fs.readFileSync(verifyBefore.env.artifactPath, "utf8"))
        : verifyBefore.env.data;

    // 3. Simulated Critic files structured evidence-backed report
    const reportPath = path.join(tmpDir, "critic-report.json");
    fs.writeFileSync(
      reportPath,
      JSON.stringify({
        issueId: "ISS-CONTRAST-1",
        taskId: "task-alpha7-e2e",
        route: "/",
        viewport: { width: 1440, height: 900 },
        category: "contrast",
        severity: "CRITICAL",
        evidence: [
          browserAvailable
            ? `live-verify-tier:${verifyBeforePayload.verificationTier}`
            : "static-source:src/styles.css",
        ],
        observed: "Body ink #9ca3af on #ffffff fails WCAG 2.2 AA contrast (~2.54:1)",
        expected: "Body ink meets WCAG 2.2 AA >= 4.5:1 against #ffffff",
        whyItMatters: "Primary copy is illegible on standard displays",
        suggestedCorrection: "Darken --color-ink token from #9ca3af to #111827",
        verificationProcedure: "Re-run ff verify and confirm zero WCAG contrast failures on /",
        relatedIssueIds: [],
        confidence: 0.98,
      }),
      "utf8",
    );

    const enqRes = await captureCli(["handoff", "enqueue", reportPath, "--assign", "builder", "--project", tmpDir]);
    assert.equal(enqRes.exitCode, 0);
    const enqPayload = enqRes.env.offloaded && enqRes.env.artifactPath
      ? JSON.parse(fs.readFileSync(enqRes.env.artifactPath, "utf8"))
      : enqRes.env.data;
    assert.equal(enqPayload.action, "CREATED");
    assert.equal(enqPayload.issue.lifecycleState, "ASSIGNED");

    // 4. Simulated Builder creates scoped DIRECT_TOKEN patch proposal and applies via apply-patch
    const proposalPath = path.join(tmpDir, "fix-contrast.proposal.json");
    fs.writeFileSync(
      proposalPath,
      JSON.stringify({
        schemaVersion: "1.0.0",
        proposalId: "prop-alpha7-contrast",
        projectDir: tmpDir,
        experimentId: "exp-a7",
        variantId: "var-dark-ink",
        patchability: "DIRECT_TOKEN",
        eligibleForAutoApply: true,
        targets: [
          {
            path: "src/styles.css",
            baseRevisionSha256: hashFileSha256(cssPath),
            edits: [
              {
                expectedOriginal: "--color-ink: #9ca3af;",
                replacement: "--color-ink: #111827;",
              },
            ],
          },
        ],
      }),
      "utf8",
    );

    const patchArgs = [
      "handoff",
      "apply-patch",
      proposalPath,
      "--project",
      tmpDir,
      "--task-id",
      "task-alpha7-e2e",
      "--issue-id",
      "ISS-CONTRAST-1",
      ...(browserAvailable ? ["--url", url] : []),
    ];
    const patchRes = await captureCli(patchArgs);
    assert.equal(patchRes.exitCode, 0);
    assert.equal(patchRes.env.data.status, "COMMITTED");
    assert.match(fs.readFileSync(cssPath, "utf8"), /--color-ink: #111827;/);

    // Builder records response -> READY_FOR_REVIEW (never VERIFIED_RESOLVED)
    const builderRespPath = path.join(tmpDir, "builder-response.json");
    fs.writeFileSync(
      builderRespPath,
      JSON.stringify({
        taskId: "task-alpha7-e2e",
        issueId: "ISS-CONTRAST-1",
        disposition: "FIXED",
        filesChanged: ["src/styles.css"],
        summary: "Darkened --color-ink token to #111827 via scoped transactional patch.",
        verificationPerformed: "ff handoff apply-patch committed cleanly",
        remainingConcerns: null,
      }),
      "utf8",
    );
    const bRes = await captureCli(["handoff", "resolve", builderRespPath, "--actor", "builder", "--project", tmpDir]);
    assert.equal(bRes.exitCode, 0);
    assert.equal(bRes.env.data.lifecycleState, "READY_FOR_REVIEW");

    // 5. Simulate interruption via checkpoint + resume (acknowledgeDrift because patch intentionally changed src/styles.css)
    const cpRes = await captureCli(["handoff", "checkpoint", "--label", "pre-critic-reverify", "--project", tmpDir]);
    assert.equal(cpRes.exitCode, 0);

    const resumeRes = await captureCli(["handoff", "resume", "--acknowledge-drift", "--project", tmpDir]);
    assert.equal(resumeRes.exitCode, 0);
    const resumePayload = resumeRes.env.offloaded && resumeRes.env.artifactPath
      ? JSON.parse(fs.readFileSync(resumeRes.env.artifactPath, "utf8"))
      : resumeRes.env.data;
    assert.equal(resumePayload.executionMode, "simulated-test");
    assert.ok(resumePayload.builderContext);
    assert.ok(resumePayload.criticContext);

    // Attempting builder self-certification via `done --actor builder` must fail
    const badDone = await captureCli(["handoff", "done", "--actor", "builder", "--project", tmpDir]);
    assert.equal(badDone.exitCode, 1);
    assert.equal(badDone.env.data.error.code, "ROLE_VIOLATION_SELF_CERTIFICATION");

    // 6. Simulated Critic re-verifies with fresh verification check and marks VERIFIED_RESOLVED
    const verifyAfter = await captureCli(verifyArgs);
    assert.equal(verifyAfter.exitCode, 0);
    const criticVerifyPath = path.join(tmpDir, "critic-verify.json");
    fs.writeFileSync(
      criticVerifyPath,
      JSON.stringify({
        taskId: "task-alpha7-e2e",
        issueId: "ISS-CONTRAST-1",
        verdict: "VERIFIED_RESOLVED",
        evidence: [browserAvailable ? "live-chromium-reverify-pass" : "static-reverify-pass"],
        summary: "Verified #111827 on #ffffff exceeds WCAG 2.2 AA contrast with zero regressions.",
      }),
      "utf8",
    );
    const cRes = await captureCli(["handoff", "resolve", criticVerifyPath, "--actor", "critic", "--project", tmpDir]);
    assert.equal(cRes.exitCode, 0);
    assert.equal(cRes.env.data.lifecycleState, "VERIFIED_RESOLVED");

    // Record measured usage and verify unavailable provider metrics stay UNAVAILABLE
    const budgetSpecPath = path.join(tmpDir, "budget-delta.json");
    fs.writeFileSync(
      budgetSpecPath,
      JSON.stringify({
        stage: "independentInspection",
        usage: { browserInspections: browserAvailable ? 2 : 0, screenshots: 0, refinementCycles: 1 },
        counters: { builderCycles: 1, criticInspections: 2 },
      }),
      "utf8",
    );
    const budRes = await captureCli(["handoff", "budget", "--record", budgetSpecPath, "--project", tmpDir]);
    assert.equal(budRes.exitCode, 0);
    assert.equal(budRes.env.data.measuredConsumption.modelInputTokens, "UNAVAILABLE");
    assert.equal(budRes.env.data.acceptedPatches, 1);

    // 7. Adaptive controller evaluates convergence -> CONVERGED, then seal receipt
    const cyclePath = path.join(tmpDir, "cycle-final.json");
    fs.writeFileSync(
      cyclePath,
      JSON.stringify({
        dimensions: {
          accessibility: "IMPROVED",
          visualHierarchy: "IMPROVED",
          responsiveBehavior: "UNCHANGED",
        },
        resolvedIssueIds: ["ISS-CONTRAST-1"],
        criticAssessment: {
          actor: "critic",
          independentVerificationPerformed: true,
          qualityTargetMet: true,
        },
        note: "All critical findings verified resolved; no regressions.",
      }),
      "utf8",
    );
    const evalRes = await captureCli(["handoff", "evaluate", cyclePath, "--project", tmpDir]);
    assert.equal(evalRes.exitCode, 0);
    assert.equal(evalRes.env.data.decision, "CONVERGED");
    assert.equal(evalRes.env.data.state, "CONVERGED");

    const sealRes = await captureCli(["handoff", "seal", "--project", tmpDir]);
    assert.equal(sealRes.exitCode, 0);
    assert.match(sealRes.env.data.sealSha256, /^[a-f0-9]{64}$/);
    assert.ok(fs.existsSync(sealRes.env.data.sealPath));

    // Human-readable output smoke check (--json=false)
    const human = await captureCli(["handoff", "status", "--project", tmpDir, "--json=false"]);
    assert.equal(human.exitCode, 0);
    assert.match(human.stdout, /Formforge Handoff:status/);
    assert.match(human.stdout, /CONVERGED/);
  } finally {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Alpha.7 CLI protect, lock, unlock and secret sanitization work cleanly", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-alpha7-cli-"));
  try {
    fs.mkdirSync(path.join(tmpDir, "src"), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, "src/app.css"), "body { color: #000; }\n", "utf8");
    fs.writeFileSync(path.join(tmpDir, ".env"), "SECRET_TOKEN=must-not-leak\n", "utf8");

    const protEnv = await captureCli(["handoff", "protect", ".env", "--project", tmpDir]);
    assert.equal(protEnv.exitCode, 1);
    assert.equal(protEnv.env.data.allowed, false);

    const protCss = await captureCli(["handoff", "protect", "src/app.css", "--project", tmpDir]);
    assert.equal(protCss.exitCode, 0);
    assert.equal(protCss.env.data.allowed, true);

    const lockRes = await captureCli(["handoff", "lock", "src/app.css", "--owner", "owner-1", "--tx", "tx-1", "--project", tmpDir]);
    assert.equal(lockRes.exitCode, 0);

    const unlockRes = await captureCli(["handoff", "unlock", "src/app.css", "--owner", "owner-1", "--tx", "tx-1", "--project", tmpDir]);
    assert.equal(unlockRes.exitCode, 0);
    assert.equal(unlockRes.env.data.releasedCount, 1);

    // Ensure session persistence strips secret-like keys
    const specPath = path.join(tmpDir, "secret-spec.json");
    fs.writeFileSync(
      specPath,
      JSON.stringify({
        intent: "Build dashboard",
        requirements: [{ note: "Keep clean", apiKey: "SUPER_SECRET_123" }],
        executionMode: "sequential-fallback",
      }),
      "utf8",
    );
    const initRes = await captureCli(["handoff", "init", "--input", specPath, "--project", tmpDir]);
    assert.equal(initRes.exitCode, 0);
    assert.equal(JSON.stringify(initRes.env).includes("SUPER_SECRET_123"), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
