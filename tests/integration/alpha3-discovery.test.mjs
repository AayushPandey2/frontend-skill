import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { validateEnvelope } from "../../skills/formforge/scripts/lib/core/schema.mjs";
import { runDiscoverCommand } from "../../skills/formforge/scripts/lib/discover/live-fetch.mjs";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TEST_DIR, "../..");
const FF_BIN = path.join(REPO_ROOT, "skills/formforge/scripts/ff.mjs");

function runFf(args, cwd) {
  const res = spawnSync(process.execPath, [FF_BIN, ...args], {
    cwd,
    encoding: "utf8",
  });
  const lines = (res.stdout || "").trim().split("\n").filter(Boolean);
  assert.equal(lines.length, 1, `Expected 1 JSON line on stdout for [${args.join(" ")}], got ${lines.length}: ${res.stdout}\nstderr: ${res.stderr}`);
  const env = JSON.parse(lines[0]);
  const check = validateEnvelope(env);
  assert.equal(check.valid, true, `Invalid Envelope v1.1.0: ${JSON.stringify(check.errors)}`);
  assert.equal(env.exitCode, res.status);
  return { status: res.status, env, stderr: res.stderr };
}

function resolvePayload(env, projectDir) {
  if (env.offloaded && env.artifactPath) {
    return JSON.parse(fs.readFileSync(path.resolve(projectDir, env.artifactPath), "utf8"));
  }
  return env.data;
}

describe("Formforge v6.0.0-alpha.3 discovery CLI (list, get, search, offload & offline fallback)", () => {
  it("runs discover list, get, and offline search via ff.mjs", (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-alpha3-disc-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

    // 1. list
    const listRes = runFf(["discover", "list", "--limit", "5", "--project", dir], dir);
    assert.equal(listRes.status, 0);
    const listData = resolvePayload(listRes.env, dir);
    assert.ok(listData.totalAvailable >= 12);
    assert.ok(listData.items.length > 0 && listData.items.length <= 5);

    // 2. get
    const targetId = listData.items[0].id;
    const getRes = runFf(["discover", "get", "--id", targetId, "--project", dir], dir);
    assert.equal(getRes.status, 0);
    const getData = resolvePayload(getRes.env, dir);
    assert.equal(getData.item.id, targetId);

    // 3. search (offline default — no network I/O)
    const searchRes = runFf(["discover", "search", "--query", "editorial hero grid", "--limit", "5", "--project", dir], dir);
    assert.equal(searchRes.status, 0);
    const searchData = resolvePayload(searchRes.env, dir);
    assert.equal(searchData.liveRequested, false);
    assert.equal(searchData.telemetry.tierUsed, "tier-1-local");
    assert.equal(searchData.telemetry.cacheStatus, "OFFLINE");
    assert.ok(searchData.results.length > 0);
  });

  it("includes project-first retrieval context when project has existing files", (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-alpha3-disc-proj-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    fs.mkdirSync(path.join(dir, "src"), { recursive: true });
    fs.writeFileSync(
      path.join(dir, "package.json"),
      JSON.stringify({ name: "proj-first", dependencies: { react: "^18.2.0", tailwindcss: "^4.0.0" } }),
      "utf8",
    );
    fs.writeFileSync(path.join(dir, "src/index.css"), `:root { --accent: #1d4ed8; }\n`, "utf8");

    const searchRes = runFf(["discover", "search", "--query", "split view application", "--project", dir], dir);
    assert.equal(searchRes.status, 0);
    const data = resolvePayload(searchRes.env, dir);
    assert.ok(data.projectContext, "Expected projectContext in discover search payload");
  });

  it("automatically offloads large discover payloads (> 6,144 bytes) to <project>/.formforge/artifacts/", (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-alpha3-disc-offload-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

    const listRes = runFf(["discover", "list", "--limit", "200", "--project", dir], dir);
    assert.equal(listRes.status, 0);
    assert.equal(listRes.env.offloaded, true, "Expected large discover list (> 6144 bytes) to offload");
    assert.ok(typeof listRes.env.artifactPath === "string" && listRes.env.artifactPath.includes(".formforge/artifacts/"));
    const absArtifact = path.resolve(dir, listRes.env.artifactPath);
    assert.equal(fs.existsSync(absArtifact), true);
    const full = JSON.parse(fs.readFileSync(absArtifact, "utf8"));
    assert.ok(Array.isArray(full.items) && full.items.length > 20);
  });

  it("degrades cleanly to local catalog with honest telemetry when --live network fails", async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-alpha3-disc-offline-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

    const failingFetch = async () => {
      throw new Error("ENOTFOUND simulated offline network");
    };

    const { envelope, exitCode } = await runDiscoverCommand(
      ["search", "--query", "editorial hero", "--live", "--project", dir, "--limit", "5"],
      { fetchImpl: failingFetch },
    );
    assert.equal(exitCode, 0);
    assert.equal(envelope.ok, true);
    const data = resolvePayload(envelope, dir);
    assert.equal(data.liveRequested, true);
    assert.equal(data.telemetry.fallbackUsed, true);
    assert.ok(data.results.length > 0, "Expected local fallback candidates when live fetch fails");
  });
});
