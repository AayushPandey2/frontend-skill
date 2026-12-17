import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

import {
  readText,
  readJson,
  writeAtomic,
  writeJsonAtomic,
  appendJsonl,
  ensureDir,
  hashBufferSha256,
  hashFileSha256,
} from "../../skills/formforge/scripts/lib/core/io.mjs";
import { SKILL_ROOT } from "../../skills/formforge/scripts/lib/core/paths.mjs";
import { FormforgeError } from "../../skills/formforge/scripts/lib/core/errors.mjs";

function makeTempDir(t, prefix = "ff-io-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("importing io.mjs performs zero filesystem writes", (t) => {
  const emptyCwd = makeTempDir(t, "ff-io-empty-");
  const moduleUrl = pathToFileURL(path.join(SKILL_ROOT, "scripts/lib/core/io.mjs")).href;

  const res = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", `import * as io from ${JSON.stringify(moduleUrl)}; console.log(typeof io.writeJsonAtomic);`],
    { cwd: emptyCwd, encoding: "utf8" },
  );

  assert.equal(res.status, 0, res.stderr);
  assert.equal(res.stdout.trim(), "function");
  assert.deepEqual(fs.readdirSync(emptyCwd), []);
});

test("hashBufferSha256 and hashFileSha256 match NIST SHA-256 test vectors", (t) => {
  // NIST FIPS 180-4 test vectors
  assert.equal(
    hashBufferSha256(""),
    "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  );
  assert.equal(
    hashBufferSha256("abc"),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
  );
  assert.equal(
    hashBufferSha256(Buffer.from("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq", "utf8")),
    "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1",
  );
  assert.equal(
    hashBufferSha256(new Uint8Array(Buffer.from("abc", "utf8"))),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
  );

  // Lowercase hex invariant
  assert.match(hashBufferSha256("test"), /^[0-9a-f]{64}$/);

  // Invalid input type
  assert.throws(
    () => hashBufferSha256(12345),
    (err) => err instanceof FormforgeError && err.code === "BAD_ARGS" && err.exitCode === 2,
  );

  // File hashing
  const dir = makeTempDir(t);
  const file = path.join(dir, "vector.txt");
  fs.writeFileSync(file, "abc", "utf8");
  assert.equal(
    hashFileSha256(file),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
  );

  assert.throws(
    () => hashFileSha256(path.join(dir, "missing.txt")),
    (err) => err instanceof FormforgeError && err.code === "ENOENT" && err.exitCode === 4,
  );
});

test("readJson returns parsed JSON and throws structured errors without fabricating line/column numbers", (t) => {
  const dir = makeTempDir(t);

  // Valid JSON with multibyte UTF-8
  const validPath = path.join(dir, "valid.json");
  const payload = { greeting: "こんにちは 🚀", count: 42, nested: [true, null] };
  fs.writeFileSync(validPath, JSON.stringify(payload), "utf8");
  assert.deepEqual(readJson(validPath), payload);

  // ENOENT
  assert.throws(
    () => readJson(path.join(dir, "does-not-exist.json")),
    (err) =>
      err instanceof FormforgeError &&
      err.code === "ENOENT" &&
      err.exitCode === 4 &&
      err.details.filePath.endsWith("does-not-exist.json") &&
      typeof err.details.cause === "string",
  );

  // INVALID_JSON (must not fabricate line/column numbers)
  const badJsonPath = path.join(dir, "broken.json");
  fs.writeFileSync(badJsonPath, '{"a": 1,\n"b": }', "utf8");
  assert.throws(
    () => readJson(badJsonPath),
    (err) =>
      err instanceof FormforgeError &&
      err.code === "INVALID_JSON" &&
      err.exitCode === 4 &&
      err.details.filePath === badJsonPath &&
      !("line" in err.details) &&
      !("column" in err.details),
  );

  // Invalid input type
  for (const bad of [null, undefined, 42, "", "   ", {}]) {
    assert.throws(
      () => readJson(bad),
      (err) => err instanceof FormforgeError && err.code === "BAD_ARGS" && err.exitCode === 2,
    );
  }

  // IO_READ_ERROR (reading a directory)
  assert.throws(
    () => readJson(dir),
    (err) => err instanceof FormforgeError && err.code === "IO_READ_ERROR" && err.exitCode === 4,
  );

  // EACCES (skip if running as root where chmod 000 is still readable)
  if (typeof process.getuid === "function" && process.getuid() !== 0) {
    const noReadPath = path.join(dir, "secret.json");
    fs.writeFileSync(noReadPath, '{"ok":true}', "utf8");
    fs.chmodSync(noReadPath, 0o000);
    try {
      assert.throws(
        () => readJson(noReadPath),
        (err) => err instanceof FormforgeError && err.code === "EACCES" && err.exitCode === 4,
      );
    } finally {
      fs.chmodSync(noReadPath, 0o644);
    }
  }
});

test("writeJsonAtomic writes atomically, returns path/bytes/sha256, and handles spaces in paths", (t) => {
  const dir = makeTempDir(t, "ff-space dir ");
  const target = path.join(dir, "nested folder", "state file.json");
  const data = { ok: true, label: "café ☕", items: [1, 2, 3] };

  const result = writeJsonAtomic(target, data, { projectDir: dir, spaces: 2 });
  assert.equal(result.path, path.resolve(target));
  assert.equal(result.bytes, fs.statSync(target).size);
  assert.equal(result.sha256, hashFileSha256(target));
  assert.deepEqual(readJson(target), data);

  // No leftover temp files
  const entries = fs.readdirSync(path.dirname(target));
  assert.deepEqual(entries, ["state file.json"]);
});

test("writeJsonAtomic preserves existing destination file on serialization or write failure and cleans up temp files", (t) => {
  const dir = makeTempDir(t, "ff-fail-");
  const target = path.join(dir, "important.json");
  const original = { version: 1, safe: true };
  const initial = writeJsonAtomic(target, original, { projectDir: dir });

  // 1. Circular reference fails before touching filesystem
  const circular = {};
  circular.self = circular;
  assert.throws(
    () => writeJsonAtomic(target, circular, { projectDir: dir }),
    (err) => err instanceof FormforgeError && err.code === "INVALID_JSON" && err.exitCode === 4,
  );
  assert.equal(hashFileSha256(target), initial.sha256);
  assert.deepEqual(readJson(target), original);
  assert.deepEqual(fs.readdirSync(dir), ["important.json"]);

  // 2. Undefined fails before touching filesystem
  assert.throws(
    () => writeJsonAtomic(target, undefined, { projectDir: dir }),
    (err) => err instanceof FormforgeError && err.code === "INVALID_JSON" && err.exitCode === 4,
  );
  assert.equal(hashFileSha256(target), initial.sha256);

  // 3. Rename failure when destination is a directory cleans up temp file
  const dirTarget = path.join(dir, "target-is-dir");
  fs.mkdirSync(dirTarget);
  assert.throws(
    () => writeJsonAtomic(dirTarget, { a: 1 }, { projectDir: dir }),
    (err) => err instanceof FormforgeError && err.exitCode === 4,
  );
  const leftoverTmp = fs.readdirSync(dir).filter((f) => f.endsWith(".tmp"));
  assert.deepEqual(leftoverTmp, [], "temp file must be cleaned up on rename failure");
  assert.equal(fs.statSync(dirTarget).isDirectory(), true);

  // 4. Read-only directory write failure preserves existing file intact
  if (typeof process.getuid === "function" && process.getuid() !== 0) {
    const roDir = path.join(dir, "ro");
    fs.mkdirSync(roDir);
    const existing = path.join(roDir, "data.json");
    const initRo = writeJsonAtomic(existing, { intact: true }, { projectDir: dir });
    fs.chmodSync(roDir, 0o555);
    try {
      assert.throws(
        () => writeJsonAtomic(existing, { intact: false }, { projectDir: dir }),
        (err) => err instanceof FormforgeError && err.code === "EACCES" && err.exitCode === 4,
      );
      assert.equal(hashFileSha256(existing), initRo.sha256);
      assert.deepEqual(readJson(existing), { intact: true });
    } finally {
      fs.chmodSync(roDir, 0o755);
    }
  }
});

test("writeJsonAtomic enforces skill immutability and project boundary", (t) => {
  const project = makeTempDir(t, "ff-bound-");
  const outside = makeTempDir(t, "ff-out-");

  // Direct write inside SKILL_ROOT blocked
  assert.throws(
    () => writeJsonAtomic(path.join(SKILL_ROOT, "forbidden.json"), { bad: true }),
    (err) => err instanceof FormforgeError && err.code === "SKILL_IMMUTABILITY_VIOLATION" && err.exitCode === 3,
  );

  // Symlink inside project pointing into SKILL_ROOT blocked
  const linkToSkill = path.join(project, "skill-link");
  fs.symlinkSync(SKILL_ROOT, linkToSkill);
  assert.throws(
    () => writeJsonAtomic(path.join(linkToSkill, "forbidden.json"), { bad: true }, { projectDir: project }),
    (err) => err instanceof FormforgeError && err.code === "SKILL_IMMUTABILITY_VIOLATION" && err.exitCode === 3,
  );

  // Write outside projectDir blocked
  assert.throws(
    () => writeJsonAtomic(path.join(outside, "escape.json"), { bad: true }, { projectDir: project }),
    (err) => err instanceof FormforgeError && err.exitCode === 3,
  );
  assert.equal(fs.existsSync(path.join(outside, "escape.json")), false);
});

test("legacy v5 io exports (readText, writeAtomic, appendJsonl, ensureDir) remain functional", (t) => {
  const dir = makeTempDir(t, "ff-legacy-io-");
  const nested = ensureDir(path.join(dir, "sub", "dir"));
  assert.equal(fs.existsSync(nested), true);

  const txtFile = path.join(nested, "hello.txt");
  writeAtomic(txtFile, "hello world");
  assert.equal(readText(txtFile), "hello world");

  const logFile = path.join(nested, "events.jsonl");
  appendJsonl(logFile, { n: 1 });
  appendJsonl(logFile, { n: 2 });
  const lines = readText(logFile).trim().split("\n").map((l) => JSON.parse(l));
  assert.deepEqual(lines, [{ n: 1 }, { n: 2 }]);
});
