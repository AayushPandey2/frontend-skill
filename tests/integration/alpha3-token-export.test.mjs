import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { validateEnvelope } from "../../skills/formforge/scripts/lib/core/schema.mjs";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TEST_DIR, "../..");
const FF_BIN = path.join(REPO_ROOT, "skills/formforge/scripts/ff.mjs");
const SKILL_ROOT = path.join(REPO_ROOT, "skills/formforge");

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

describe("Formforge v6.0.0-alpha.3 token generation, export, verification, boundaries & hue collision", () => {
  it("generates DTCG, CSS, and Tailwind v4 artifacts and passes normative WCAG AA verification", (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-alpha3-tokens-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

    const gen = runFf(["tokens", "generate", "--seed", "#2563eb", "--format", "all", "--theme", "both", "--project", dir], dir);
    assert.equal(gen.status, 0);
    assert.equal(gen.env.ok, true);
    assert.equal(gen.env.data.subcommand, "generate");
    assert.equal(gen.env.data.writtenFiles.length, 3);

    const outDir = path.join(dir, ".formforge/generated-tokens");
    const dtcgPath = path.join(outDir, "tokens.dtcg.json");
    const cssPath = path.join(outDir, "tokens.css");
    const twPath = path.join(outDir, "tokens.tailwind.css");

    assert.equal(fs.existsSync(dtcgPath), true);
    assert.equal(fs.existsSync(cssPath), true);
    assert.equal(fs.existsSync(twPath), true);

    const cssText = fs.readFileSync(cssPath, "utf8");
    assert.match(cssText, /:root\s*\{/);
    assert.match(cssText, /--formforge-color-accent:/);
    assert.match(cssText, /\[data-theme="dark"\]/);

    const twText = fs.readFileSync(twPath, "utf8");
    assert.match(twText, /@theme\s*\{/);

    const ver = runFf(["tokens", "verify", "--input", dtcgPath, "--target-level", "AA", "--project", dir], dir);
    assert.equal(ver.status, 0);
    const verData = resolvePayload(ver.env, dir);
    assert.equal(verData.ok, true);
    assert.equal(verData.wcagNormative.failedPairs.length, 0);
    assert.equal(verData.apcaAdvisory.advisoryOnly, true);
  });

  it("records project-local history.json and emits hue collision advisory (< 15 deg) on repeated nearby seeds", (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-alpha3-hue-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

    const first = runFf(["tokens", "generate", "--seed", "#2563eb", "--project", dir], dir);
    assert.equal(first.status, 0);
    const historyPath = path.join(dir, ".formforge/history.json");
    assert.equal(fs.existsSync(historyPath), true);

    // Nearly identical cobalt hue -> should trigger hue collision advisory without blocking
    const second = runFf(["tokens", "generate", "--seed", "#1d4ed8", "--project", dir], dir);
    assert.equal(second.status, 0);
    assert.equal(second.env.data.hueCollision?.collision, true);
    assert.ok(second.env.warnings.length > 0, "Expected hue collision advisory warning");
  });

  it("blocks writing token artifacts into SKILL_ROOT or outside --project (exit 3)", (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-alpha3-boundary-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

    const skillWrite = runFf(["tokens", "generate", "--seed", "#2563eb", "--out", SKILL_ROOT, "--project", dir], dir);
    assert.equal(skillWrite.status, 3);
    assert.equal(skillWrite.env.ok, false);
    assert.ok(
      skillWrite.env.data.error.code === "SKILL_IMMUTABILITY_VIOLATION" ||
        skillWrite.env.data.error.code === "PATH_OUTSIDE_PROJECT",
    );
  });

  it("supports human-readable --json=false output for tokens generate and verify", (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-alpha3-tok-human-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

    const genHuman = spawnSync(
      process.execPath,
      [FF_BIN, "tokens", "generate", "--seed", "#0f766e", "--project", dir, "--json=false"],
      { cwd: dir, encoding: "utf8" },
    );
    assert.equal(genHuman.status, 0);
    assert.match(genHuman.stdout, /Generated 3 token artifact/);

    const dtcgPath = path.join(dir, ".formforge/generated-tokens/tokens.dtcg.json");
    const verHuman = spawnSync(
      process.execPath,
      [FF_BIN, "tokens", "verify", "--input", dtcgPath, "--project", dir, "--json=false"],
      { cwd: dir, encoding: "utf8" },
    );
    assert.equal(verHuman.status, 0);
    assert.match(verHuman.stdout, /PASS/);
  });
});
