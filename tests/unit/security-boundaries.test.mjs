/**
 * Security and input-boundary tests.
 *
 * Covers:
 * - redactSensitiveText / redactSensitiveData / buildErrorEnvelope secret redaction
 * - runVerifyCommand --url embedded-credential rejection
 * - applyPatchTransaction safety: unrelated files preserved, stale conflict, protected targets,
 *   CSS injection rejection, rollback conflict preserving external concurrent edits
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { hashFileSha256 } from "../../skills/formforge/scripts/lib/core/io.mjs";
import { redactSensitiveData, redactSensitiveText } from "../../skills/formforge/scripts/lib/core/errors.mjs";
import { buildErrorEnvelope } from "../../skills/formforge/scripts/lib/core/contract.mjs";
import { runVerifyCommand } from "../../skills/formforge/scripts/lib/verify/backend.mjs";
import { applyPatchTransaction } from "../../skills/formforge/scripts/lib/handoff/recovery.mjs";

function makeTempDir(prefix = "ff-sec-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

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
  const dir = makeTempDir("ff-patch-");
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
