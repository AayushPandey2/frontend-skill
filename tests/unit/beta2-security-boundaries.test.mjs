/**
 * Formforge v6.0.0-beta.2 security & input-boundary tests.
 *
 * Covers:
 * - startBenchmarkServer symlink-escape blocking, malformed percent-encoding (400), null bytes (400)
 * - validateRunId / runBenchmarkSuite / loadBenchmarkRun traversal rejection
 * - redactSensitiveText / redactSensitiveData / buildErrorEnvelope / logError secret redaction
 * - runVerifyCommand --url embedded-credential rejection
 * - applyPatchTransaction safety: unrelated files preserved, stale conflict, protected targets,
 *   CSS injection rejection, rollback conflict preserving external concurrent edits
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { hashFileSha256 } from "../../skills/formforge/scripts/lib/core/io.mjs";
import { redactSensitiveData, redactSensitiveText } from "../../skills/formforge/scripts/lib/core/errors.mjs";
import { buildErrorEnvelope } from "../../skills/formforge/scripts/lib/core/contract.mjs";
import { logError } from "../../skills/formforge/scripts/lib/core/logging.mjs";
import { runVerifyCommand } from "../../skills/formforge/scripts/lib/verify/backend.mjs";
import { applyPatchTransaction } from "../../skills/formforge/scripts/lib/handoff/recovery.mjs";
import { startBenchmarkServer } from "../../benchmarks/lib/isolation.mjs";
import { loadBenchmarkRun, runBenchmarkSuite, validateRunId } from "../../benchmarks/lib/runner.mjs";

function makeTempDir(prefix = "ff-beta2-sec-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function httpGetRaw(port, rawPath) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, path: rawPath, method: "GET" }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => { body += chunk; });
      res.on("end", () => resolve({ status: res.statusCode, body }));
    });
    req.on("error", reject);
    req.end();
  });
}

test("startBenchmarkServer blocks symlink escapes, returns 400 on malformed URI and null bytes", async () => {
  const base = makeTempDir();
  const root = path.join(base, "site");
  const outside = path.join(base, "secret.txt");
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, "index.html"), "<h1>Safe</h1>", "utf8");
  fs.writeFileSync(outside, "TOP_SECRET_HOST_CONTENT", "utf8");
  fs.symlinkSync(outside, path.join(root, "leak.txt"));

  const srv = await startBenchmarkServer(root);
  try {
    const okRes = await httpGetRaw(srv.port, "/");
    assert.equal(okRes.status, 200);
    assert.match(okRes.body, /Safe/);

    const symRes = await httpGetRaw(srv.port, "/leak.txt");
    assert.equal(symRes.status, 404);
    assert.equal(symRes.body.includes("TOP_SECRET_HOST_CONTENT"), false);

    const travRes = await httpGetRaw(srv.port, "/../secret.txt");
    assert.equal(travRes.status, 404);
    assert.equal(travRes.body.includes("TOP_SECRET_HOST_CONTENT"), false);

    const badEnc = await httpGetRaw(srv.port, "/%E0%A4%A");
    assert.equal(badEnc.status, 400);

    const nullByte = await httpGetRaw(srv.port, "/index.html%00.txt");
    assert.equal(nullByte.status, 400);
  } finally {
    await srv.close();
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test("benchmark runId / resumeRunId / loadBenchmarkRun reject path traversal", async () => {
  for (const badId of ["../escape", "a/b", "a\\b", ".hidden", "foo..bar", ""]) {
    assert.throws(() => validateRunId(badId), /Invalid runId/);
  }
  assert.equal(validateRunId("beta2-run_01.ok"), "beta2-run_01.ok");

  await assert.rejects(
    () => runBenchmarkSuite({ taskId: "mkt-saas-landing", runId: "../../outside" }),
    /Invalid --run-id/,
  );
  await assert.rejects(
    () => runBenchmarkSuite({ taskId: "mkt-saas-landing", resumeRunId: "../outside" }),
    /Invalid --resume/,
  );
  assert.throws(() => loadBenchmarkRun("../../nonexistent"), /Invalid runId/);
});

test("secret redaction strips tokens, bearer headers, keys, and URL credentials from errors and logs", () => {
  const sample = "Failed calling https://admin:s3cr3tPass@example.com/api with Bearer eyJhbGciOiJIUzI1NiJ9.abc and api_key=MY_API_KEY and sk_live_1234567890abcdef and ghp_abcdefghij1234567890 and AIzaSyD1234567890abcdef";
  const redacted = redactSensitiveText(sample);
  assert.equal(redacted.includes("s3cr3tPass"), false);
  assert.equal(redacted.includes("eyJhbGciOiJIUzI1NiJ9"), false);
  assert.equal(redacted.includes("MY_API_KEY"), false);
  assert.equal(redacted.includes("sk_live_1234567890abcdef"), false);
  assert.equal(redacted.includes("ghp_abcdefghij1234567890"), false);
  assert.equal(redacted.includes("AIzaSyD1234567890abcdef"), false);
  assert.match(redacted, /https:\/\/\[REDACTED\]@example\.com\/api/);

  const nested = redactSensitiveData({ url: "https://u:p@host.test", apiKey: "secret-val", nested: { password: "pw", note: "Bearer tok123456" } });
  assert.equal(nested.url, "https://[REDACTED]@host.test");
  assert.equal(nested.apiKey, "[REDACTED]");
  assert.equal(nested.nested.password, "[REDACTED]");
  assert.equal(nested.nested.note, "Bearer [REDACTED]");

  const env = buildErrorEnvelope({
    command: "verify",
    code: "BAD_ARGS",
    message: sample,
    exitCode: 2,
    details: { authorization: "Bearer abcdef12345", url: "https://user:pass@localhost:3000" },
    warnings: ["token=xyz987"],
  });
  const serialized = JSON.stringify(env);
  assert.equal(serialized.includes("s3cr3tPass"), false);
  assert.equal(serialized.includes("abcdef12345"), false);
  assert.equal(serialized.includes("pass@localhost"), false);
  assert.equal(serialized.includes("xyz987"), false);

  const origErr = console.error;
  let captured = "";
  console.error = (msg) => { captured += String(msg); };
  try {
    logError({ message: "Bearer secret_log_token", code: "ERR", exitCode: 4, details: { password: "hidden" } }, true);
  } finally {
    console.error = origErr;
  }
  assert.equal(captured.includes("secret_log_token"), false);
  assert.equal(captured.includes("hidden"), false);
});

test("runVerifyCommand rejects --url containing embedded credentials and redacts them", async () => {
  const { envelope: res } = await runVerifyCommand(["--url", "http://alice:hunter2@127.0.0.1:4173", "--json"]);
  const text = JSON.stringify(res);
  assert.equal(res.ok, false);
  assert.equal(res.exitCode, 2);
  assert.match(res.data?.error?.message || "", /must not contain embedded credentials/i);
  assert.equal(text.includes("hunter2"), false);
});

test("applyPatchTransaction preserves unrelated files, blocks stale conflicts/protected targets/CSS injection, and protects concurrent edits on rollback", async () => {
  const dir = makeTempDir("ff-beta2-patch-");
  try {
    const cssPath = path.join(dir, "styles.css");
    const unrelatedPath = path.join(dir, "user-notes.txt");
    const envPath = path.join(dir, ".env");
    fs.writeFileSync(cssPath, ":root { --accent: #333333; }\n", "utf8");
    fs.writeFileSync(unrelatedPath, "UNRELATED_USER_WORK\n", "utf8");
    fs.writeFileSync(envPath, "SECRET=1\n", "utf8");

    // 1. Protected .env target rejected
    const protRes = await applyPatchTransaction({
      projectDir: dir,
      proposal: {
        schemaVersion: "1.0.0",
        proposalId: "prop-prot",
        projectDir: dir,
        experimentId: "exp-prot",
        variantId: "var-1",
        patchability: "DIRECT_CSS",
        eligibleForAutoApply: true,
        targets: [{ path: ".env", baseRevisionSha256: hashFileSha256(envPath), edits: [{ expectedOriginal: "SECRET=1", replacement: "SECRET=2" }] }],
      },
    });
    assert.equal(protRes.ok, false);
    assert.equal(protRes.mutated, false);
    assert.equal(fs.readFileSync(envPath, "utf8"), "SECRET=1\n");

    // 2. CSS injection rejected
    const injRes = await applyPatchTransaction({
      projectDir: dir,
      proposal: {
        schemaVersion: "1.0.0",
        proposalId: "prop-inj",
        projectDir: dir,
        experimentId: "exp-inj",
        variantId: "var-1",
        patchability: "DIRECT_CSS",
        eligibleForAutoApply: true,
        targets: [{ path: "styles.css", baseRevisionSha256: hashFileSha256(cssPath), edits: [{ expectedOriginal: "#333333", replacement: "#111; } </style><script>alert(1)</script>" }] }],
      },
    });
    assert.equal(injRes.ok, false);
    assert.equal(injRes.mutated, false);

    // 3. Stale source conflict detected when file changes after proposal generation
    const oldSha = hashFileSha256(cssPath);
    fs.writeFileSync(cssPath, ":root { --accent: #444444; }\n", "utf8");
    const staleRes = await applyPatchTransaction({
      projectDir: dir,
      proposal: {
        schemaVersion: "1.0.0",
        proposalId: "prop-stale",
        projectDir: dir,
        experimentId: "exp-stale",
        variantId: "var-1",
        patchability: "DIRECT_CSS",
        eligibleForAutoApply: true,
        targets: [{ path: "styles.css", baseRevisionSha256: oldSha, edits: [{ expectedOriginal: "#333333", replacement: "#111111" }] }],
      },
    });
    assert.equal(staleRes.ok, false);
    assert.equal(staleRes.code, "STALE_SOURCE_CONFLICT");
    assert.equal(fs.readFileSync(cssPath, "utf8"), ":root { --accent: #444444; }\n");

    // 4. Rollback conflict preserves concurrent external modification instead of silently overwriting
    const liveSha = hashFileSha256(cssPath);
    const rbRes = await applyPatchTransaction({
      projectDir: dir,
      proposal: {
        schemaVersion: "1.0.0",
        proposalId: "prop-rb",
        projectDir: dir,
        experimentId: "exp-rb",
        variantId: "var-1",
        patchability: "DIRECT_CSS",
        eligibleForAutoApply: true,
        targets: [{ path: "styles.css", baseRevisionSha256: liveSha, edits: [{ expectedOriginal: "#444444", replacement: "#222222" }] }],
      },
      verifyFn: async () => {
        fs.writeFileSync(cssPath, ":root { --accent: #999999; /* user concurrent edit */ }\n", "utf8");
        return { ok: false, reason: "Simulated regression" };
      },
    });
    assert.equal(rbRes.ok, false);
    assert.equal(rbRes.code, "ROLLBACK_CONFLICT");
    assert.equal(fs.readFileSync(cssPath, "utf8"), ":root { --accent: #999999; /* user concurrent edit */ }\n");
    assert.equal(fs.readFileSync(unrelatedPath, "utf8"), "UNRELATED_USER_WORK\n");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
