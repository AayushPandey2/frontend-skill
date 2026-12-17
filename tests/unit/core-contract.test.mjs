import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

import {
  SCHEMA_VERSION,
  EXIT_CODES,
  OFFLOAD_THRESHOLDS,
  getOffloadThreshold,
  createTimer,
  summarizePayload,
  buildEnvelope,
  buildErrorEnvelope,
} from "../../skills/formforge/scripts/lib/core/contract.mjs";
import { SKILL_ROOT, getRuntimePaths } from "../../skills/formforge/scripts/lib/core/paths.mjs";
import { readJson } from "../../skills/formforge/scripts/lib/core/io.mjs";
import { FormforgeError } from "../../skills/formforge/scripts/lib/core/errors.mjs";

function makeTempDir(t, prefix = "ff-contract-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/**
 * Construct a plain object `{ p: "a".repeat(n) }` whose exact UTF-8 JSON byte length
 * equals `targetBytes`. `JSON.stringify({ p: "" })` is `{"p":""}` = 8 bytes.
 */
function makeExactAsciiPayload(targetBytes) {
  const overhead = Buffer.byteLength(JSON.stringify({ p: "" }), "utf8");
  assert.ok(targetBytes >= overhead, "targetBytes must be >= 8");
  const payload = { p: "a".repeat(targetBytes - overhead) };
  assert.equal(Buffer.byteLength(JSON.stringify(payload), "utf8"), targetBytes);
  return payload;
}

test("importing contract.mjs performs zero filesystem writes", (t) => {
  const emptyCwd = makeTempDir(t, "ff-contract-empty-");
  const moduleUrl = pathToFileURL(path.join(SKILL_ROOT, "scripts/lib/core/contract.mjs")).href;

  const res = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", `import * as c from ${JSON.stringify(moduleUrl)}; console.log(c.SCHEMA_VERSION);`],
    { cwd: emptyCwd, encoding: "utf8" },
  );

  assert.equal(res.status, 0, res.stderr);
  assert.equal(res.stdout.trim(), "1.1.0");
  assert.deepEqual(fs.readdirSync(emptyCwd), []);
});

test("constants and getOffloadThreshold match v1.1.0 contract", () => {
  assert.equal(SCHEMA_VERSION, "1.1.0");
  assert.equal(Object.isFrozen(EXIT_CODES), true);
  assert.deepEqual(EXIT_CODES, {
    OK: 0,
    CHECK_FAILED: 1,
    BAD_ARGS: 2,
    BLOCKED: 3,
    INTERNAL_ERROR: 4,
  });
  assert.equal(Object.isFrozen(OFFLOAD_THRESHOLDS), true);
  assert.deepEqual(OFFLOAD_THRESHOLDS, {
    verify: 6144,
    discover: 6144,
    default: 4096,
  });

  assert.equal(getOffloadThreshold("verify"), 6144);
  assert.equal(getOffloadThreshold("discover"), 6144);
  assert.equal(getOffloadThreshold("doctor"), 4096);
  assert.equal(getOffloadThreshold("route"), 4096);
  assert.equal(getOffloadThreshold("default"), 4096);
  assert.equal(getOffloadThreshold("unknown-cmd"), 4096);
});

test("createTimer returns finite non-negative monotonic milliseconds", async () => {
  const timer = createTimer();
  const t0 = timer.elapsedMs();
  assert.equal(typeof t0, "number");
  assert.equal(Number.isFinite(t0), true);
  assert.ok(t0 >= 0);

  await new Promise((r) => setTimeout(r, 10));
  const t1 = timer.elapsedMs();
  assert.ok(t1 >= t0);
});

test("summarizePayload supports generic summary and custom projector with non-empty fallback", () => {
  const data = { status: "passed", checks: [1, 2, 3], notes: ["a"], meta: { x: 1 } };
  const generic = summarizePayload("doctor", data);
  assert.deepEqual(generic, {
    summary: true,
    command: "doctor",
    originalKeys: ["status", "checks", "notes", "meta"],
    keyCount: 4,
    arrayCounts: { checks: 3, notes: 1 },
    status: "passed",
  });

  const custom = summarizePayload("doctor", data, (d) => ({ status: d.status, checkCount: d.checks.length }));
  assert.deepEqual(custom, { status: "passed", checkCount: 3 });

  // Empty projector result falls back to non-empty generic summary
  const fallback = summarizePayload("doctor", data, () => ({}));
  assert.equal(fallback.summary, true);
  assert.equal(fallback.keyCount, 4);
});

test("buildEnvelope enforces exact 4095 / 4096 / 4097 byte offload boundaries for default commands", async (t) => {
  const project = makeTempDir(t, "ff-4096-");
  const runtime = getRuntimePaths(project);

  // 4095 bytes -> inline
  const data4095 = makeExactAsciiPayload(4095);
  const env4095 = await buildEnvelope({
    command: "doctor",
    ok: true,
    exitCode: 0,
    durationMs: 1.5,
    data: data4095,
    warnings: ["w1"],
    projectDir: project,
  });
  assert.equal(env4095.schemaVersion, "1.1.0");
  assert.equal(env4095.offloaded, false);
  assert.equal(env4095.artifactPath, null);
  assert.deepEqual(env4095.data, data4095);
  assert.deepEqual(env4095.warnings, ["w1"]);
  assert.equal(fs.existsSync(runtime.artifacts), false);

  // 4096 bytes -> inline (threshold is strictly > 4096)
  const data4096 = makeExactAsciiPayload(4096);
  const env4096 = await buildEnvelope({
    command: "doctor",
    ok: true,
    exitCode: 0,
    durationMs: 2,
    data: data4096,
    projectDir: project,
  });
  assert.equal(env4096.offloaded, false);
  assert.equal(env4096.artifactPath, null);
  assert.deepEqual(env4096.data, data4096);
  assert.equal(fs.existsSync(runtime.artifacts), false);

  // 4097 bytes -> offloaded
  const data4097 = makeExactAsciiPayload(4097);
  const env4097 = await buildEnvelope({
    command: "doctor",
    ok: true,
    exitCode: 0,
    durationMs: 3,
    data: data4097,
    projectDir: project,
  });
  assert.equal(env4097.offloaded, true);
  assert.equal(typeof env4097.artifactPath, "string");
  assert.equal(path.dirname(env4097.artifactPath), runtime.artifacts);
  assert.match(path.basename(env4097.artifactPath), /^doctor-\d{4}-\d{2}-\d{2}T.*-[0-9a-f]{12}\.json$/);
  assert.deepEqual(readJson(env4097.artifactPath), data4097);
  assert.ok(Object.keys(env4097.data).length > 0, "inline summary must be non-empty");
  assert.equal(env4097.data.summary, true);
});

test("buildEnvelope enforces exact 6143 / 6144 / 6145 byte offload boundaries for verify and discover", async (t) => {
  for (const command of ["verify", "discover"]) {
    const project = makeTempDir(t, `ff-6144-${command}-`);

    const env6143 = await buildEnvelope({
      command,
      ok: true,
      exitCode: 0,
      durationMs: 1,
      data: makeExactAsciiPayload(6143),
      projectDir: project,
    });
    assert.equal(env6143.offloaded, false);
    assert.equal(env6143.artifactPath, null);

    const env6144 = await buildEnvelope({
      command,
      ok: true,
      exitCode: 0,
      durationMs: 1,
      data: makeExactAsciiPayload(6144),
      projectDir: project,
    });
    assert.equal(env6144.offloaded, false);
    assert.equal(env6144.artifactPath, null);

    const data6145 = makeExactAsciiPayload(6145);
    const env6145 = await buildEnvelope({
      command,
      ok: true,
      exitCode: 0,
      durationMs: 1,
      data: data6145,
      projectDir: project,
    });
    assert.equal(env6145.offloaded, true);
    assert.equal(typeof env6145.artifactPath, "string");
    assert.match(path.basename(env6145.artifactPath), new RegExp(`^${command}-.*\\.json$`));
    assert.deepEqual(readJson(env6145.artifactPath), data6145);
  }
});

test("buildEnvelope measures exact UTF-8 byte length for multibyte characters", async (t) => {
  const project = makeTempDir(t, "ff-utf8-");

  // '中' is 1 JS UTF-16 code unit, 3 UTF-8 bytes.
  // Overhead `{"p":""}` = 8 bytes. 1362 * 3 = 4086 -> + 8 = 4094 bytes; + "aa" = 4096 bytes.
  const exact4096Utf8 = { p: "中".repeat(1362) + "aa" };
  assert.ok(JSON.stringify(exact4096Utf8).length < 2000, "char length must be well below 4096");
  assert.equal(Buffer.byteLength(JSON.stringify(exact4096Utf8), "utf8"), 4096);

  const envInline = await buildEnvelope({
    command: "tokens",
    ok: true,
    exitCode: 0,
    durationMs: 1,
    data: exact4096Utf8,
    projectDir: project,
  });
  assert.equal(envInline.offloaded, false);

  // Add 1 byte -> 4097 UTF-8 bytes (still < 2000 JS chars) -> MUST offload
  const exact4097Utf8 = { p: "中".repeat(1362) + "aaa" };
  assert.ok(JSON.stringify(exact4097Utf8).length < 2000);
  assert.equal(Buffer.byteLength(JSON.stringify(exact4097Utf8), "utf8"), 4097);

  const envOffloaded = await buildEnvelope({
    command: "tokens",
    ok: true,
    exitCode: 0,
    durationMs: 1,
    data: exact4097Utf8,
    projectDir: project,
  });
  assert.equal(envOffloaded.offloaded, true);
  assert.deepEqual(readJson(envOffloaded.artifactPath), exact4097Utf8);
});

test("buildEnvelope handles concurrent artifact creation without filename collisions", async (t) => {
  const project = makeTempDir(t, "ff-concurrent-");
  const count = 20;

  const envelopes = await Promise.all(
    Array.from({ length: count }, (_, idx) => {
      const data = { index: idx, blob: "x".repeat(5000) };
      return buildEnvelope({
        command: "extract",
        ok: true,
        exitCode: 0,
        durationMs: idx,
        data,
        projectDir: project,
      });
    }),
  );

  const paths = new Set(envelopes.map((e) => e.artifactPath));
  assert.equal(paths.size, count, "all concurrent artifacts must have distinct filenames");

  envelopes.forEach((env, idx) => {
    assert.equal(env.offloaded, true);
    const stored = readJson(env.artifactPath);
    assert.equal(stored.index, idx);
    assert.equal(stored.blob.length, 5000);
  });
});

test("buildEnvelope propagates artifact write failures without claiming offloaded: true", async (t) => {
  const large = makeExactAsciiPayload(5000);

  // 1. Skill root immutability violation
  await assert.rejects(
    () =>
      buildEnvelope({
        command: "doctor",
        ok: true,
        exitCode: 0,
        durationMs: 1,
        data: large,
        projectDir: SKILL_ROOT,
      }),
    (err) => err instanceof FormforgeError && err.code === "SKILL_IMMUTABILITY_VIOLATION" && err.exitCode === 3,
  );

  // 2. Filesystem error when .formforge is a regular file blocking directory creation
  const brokenProject = makeTempDir(t, "ff-broken-proj-");
  fs.writeFileSync(path.join(brokenProject, ".formforge"), "not-a-directory", "utf8");

  await assert.rejects(
    () =>
      buildEnvelope({
        command: "doctor",
        ok: true,
        exitCode: 0,
        durationMs: 1,
        data: large,
        projectDir: brokenProject,
      }),
    (err) => err instanceof FormforgeError && err.exitCode === 4,
  );
});

test("buildEnvelope validates envelope invariants strictly", async () => {
  await assert.rejects(
    () => buildEnvelope({ command: "", ok: true, exitCode: 0, durationMs: 0 }),
    (err) => err instanceof FormforgeError && err.code === "INVALID_ENVELOPE_INPUT",
  );
  await assert.rejects(
    () => buildEnvelope({ command: "doctor", ok: true, exitCode: 1, durationMs: 0 }),
    (err) => err instanceof FormforgeError && err.code === "INVALID_ENVELOPE_INPUT",
  );
  await assert.rejects(
    () => buildEnvelope({ command: "doctor", ok: false, exitCode: 0, durationMs: 0 }),
    (err) => err instanceof FormforgeError && err.code === "INVALID_ENVELOPE_INPUT",
  );
  await assert.rejects(
    () => buildEnvelope({ command: "doctor", ok: false, exitCode: 5, durationMs: 0 }),
    (err) => err instanceof FormforgeError && err.code === "INVALID_ENVELOPE_INPUT",
  );
  await assert.rejects(
    () => buildEnvelope({ command: "doctor", ok: true, exitCode: 0, durationMs: -1 }),
    (err) => err instanceof FormforgeError && err.code === "INVALID_ENVELOPE_INPUT",
  );
  await assert.rejects(
    () => buildEnvelope({ command: "doctor", ok: true, exitCode: 0, durationMs: Number.NaN }),
    (err) => err instanceof FormforgeError && err.code === "INVALID_ENVELOPE_INPUT",
  );
  await assert.rejects(
    () => buildEnvelope({ command: "doctor", ok: true, exitCode: 0, durationMs: 0, warnings: "not-array" }),
    (err) => err instanceof FormforgeError && err.code === "INVALID_ENVELOPE_INPUT",
  );
  await assert.rejects(
    () => buildEnvelope({ command: "doctor", ok: true, exitCode: 0, durationMs: 0, data: [1, 2] }),
    (err) => err instanceof FormforgeError && err.code === "INVALID_ENVELOPE_INPUT",
  );
});

test("buildErrorEnvelope synchronously produces valid v1.1.0 error envelopes", () => {
  const errEnv = buildErrorEnvelope({
    command: "doctor",
    code: "BAD_ARGS",
    message: "Unknown flag --foo",
    exitCode: EXIT_CODES.BAD_ARGS,
    durationMs: 0.42,
    details: { flag: "--foo" },
    warnings: ["deprecated"],
  });

  assert.deepEqual(errEnv, {
    schemaVersion: "1.1.0",
    command: "doctor",
    ok: false,
    exitCode: 2,
    durationMs: 0.42,
    offloaded: false,
    artifactPath: null,
    warnings: ["deprecated"],
    data: {
      error: {
        code: "BAD_ARGS",
        message: "Unknown flag --foo",
        details: { flag: "--foo" },
      },
    },
  });

  // Invalid exitCode 0 is normalized to INTERNAL_ERROR (4) to preserve invariant
  const normalized = buildErrorEnvelope({ command: "verify", code: "OOPS", message: "boom", exitCode: 0 });
  assert.equal(normalized.ok, false);
  assert.equal(normalized.exitCode, 4);
  assert.equal(normalized.offloaded, false);
  assert.equal(normalized.artifactPath, null);
});
