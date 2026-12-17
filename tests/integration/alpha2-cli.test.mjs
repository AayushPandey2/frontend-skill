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
const ROOT_FORWARDER = path.join(REPO_ROOT, "scripts/formforge.mjs");

function createFixtureProject() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-alpha2-cli-"));
  fs.mkdirSync(path.join(dir, "src"), { recursive: true });
  fs.writeFileSync(
    path.join(dir, "package.json"),
    JSON.stringify({ name: "alpha2-fixture", version: "1.0.0", dependencies: { react: "^18.2.0" } }, null, 2),
    "utf8",
  );
  fs.writeFileSync(
    path.join(dir, "src/tokens.css"),
    `:root {\n  --brand-primary: #0f766e;\n  --surface-0: #f8fafc;\n  --text-main: #0f172a;\n}\n`,
    "utf8",
  );
  fs.writeFileSync(
    path.join(dir, "src/Hero.jsx"),
    `export function Hero() { return <section><h1>Hello</h1></section>; }\n`,
    "utf8",
  );
  return dir;
}

function runCmd(entry, args, cwd = REPO_ROOT) {
  return spawnSync(process.execPath, [entry, ...args], { cwd, encoding: "utf8" });
}

function parseEnvelope(res) {
  const trimmed = (res.stdout || "").trim();
  const lines = trimmed ? trimmed.split("\n") : [];
  assert.equal(lines.length, 1, `Expected 1 JSON line on stdout, got ${lines.length}: ${res.stdout}`);
  const env = JSON.parse(lines[0]);
  const check = validateEnvelope(env);
  assert.equal(check.valid, true, `Invalid Envelope v1.1.0: ${JSON.stringify(check.errors)}`);
  assert.equal(env.exitCode, res.status, `Envelope exitCode (${env.exitCode}) != child status (${res.status})`);
  return env;
}

describe("Formforge v6.0.0-alpha.2 CLI integration (doctor, route, extract & unavailable commands)", () => {
  it("runs doctor, route, and extract end-to-end via both ff.mjs and scripts/formforge.mjs", (t) => {
    const fixture = createFixtureProject();
    t.after(() => fs.rmSync(fixture, { recursive: true, force: true }));

    for (const entry of [FF_BIN, ROOT_FORWARDER]) {
      // doctor JSON
      const docRes = runCmd(entry, ["doctor", "--project", fixture]);
      assert.equal(docRes.status, 0, `doctor failed: ${docRes.stdout}\n${docRes.stderr}`);
      assert.equal(docRes.stderr, "");
      const docEnv = parseEnvelope(docRes);
      assert.equal(docEnv.command, "doctor");
      assert.equal(docEnv.ok, true);
      assert.equal(docEnv.data.mandatoryOk, true);

      // doctor human mode
      const docHuman = runCmd(entry, ["doctor", "--project", fixture, "--json=false"]);
      assert.equal(docHuman.status, 0);
      assert.match(docHuman.stdout, /Formforge Doctor/);

      // route JSON
      const routeRes = runCmd(entry, ["route", "--intent", "Build a SaaS landing page", "--project", fixture]);
      assert.equal(routeRes.status, 0, `route failed: ${routeRes.stdout}\n${routeRes.stderr}`);
      assert.equal(routeRes.stderr, "");
      const routeEnv = parseEnvelope(routeRes);
      assert.equal(routeEnv.command, "route");
      assert.equal(routeEnv.ok, true);
      const routeData = routeEnv.offloaded && routeEnv.artifactPath
        ? JSON.parse(fs.readFileSync(path.resolve(fixture, routeEnv.artifactPath), "utf8"))
        : routeEnv.data;
      assert.equal(routeData.primaryIntent, "build");
      assert.equal(routeData.registers.primary, "persuasive-marketing");

      // route human mode
      const routeHuman = runCmd(entry, ["route", "--intent", "Build a SaaS landing page", "--project", fixture, "--json=false"]);
      assert.equal(routeHuman.status, 0);
      assert.match(routeHuman.stdout, /Formforge Route/);

      // extract JSON
      const extRes = runCmd(entry, ["extract", "--project", fixture]);
      assert.equal(extRes.status, 0, `extract failed: ${extRes.stdout}\n${extRes.stderr}`);
      assert.equal(extRes.stderr, "");
      const extEnv = parseEnvelope(extRes);
      assert.equal(extEnv.command, "extract");
      assert.equal(extEnv.ok, true);
      assert.equal(fs.existsSync(path.join(fixture, ".formforge/extracted-design/DESIGN.md")), true);
      assert.equal(fs.existsSync(path.join(fixture, ".formforge/artifacts/extracted-design.json")), true);

      // extract human mode
      const extHuman = runCmd(entry, ["extract", "--project", fixture, "--json=false"]);
      assert.equal(extHuman.status, 0);
      assert.match(extHuman.stdout, /Formforge Extract/);
    }
  });

  it("enforces EXISTING_FILE_PROTECTED (exit 3) on extract --out unless --overwrite is passed", (t) => {
    const fixture = createFixtureProject();
    t.after(() => fs.rmSync(fixture, { recursive: true, force: true }));
    const customOut = path.join(fixture, "DESIGN.md");
    fs.writeFileSync(customOut, "# Hand-authored design doc\n", "utf8");

    const blocked = runCmd(FF_BIN, ["extract", "--project", fixture, "--out", customOut]);
    assert.equal(blocked.status, 3);
    const blockedEnv = parseEnvelope(blocked);
    assert.equal(blockedEnv.ok, false);
    assert.equal(blockedEnv.data.error.code, "EXISTING_FILE_PROTECTED");

    const allowed = runCmd(FF_BIN, ["extract", "--project", fixture, "--out", customOut, "--overwrite"]);
    assert.equal(allowed.status, 0);
    const allowedEnv = parseEnvelope(allowed);
    assert.equal(allowedEnv.ok, true);
    assert.match(fs.readFileSync(customOut, "utf8"), /# Existing Project Design System/);
  });

  it("returns exit 2 for missing required args and exit 3 for the 2 unavailable future commands", () => {
    const missingIntent = runCmd(FF_BIN, ["route"]);
    assert.equal(missingIntent.status, 2);
    const missingEnv = parseEnvelope(missingIntent);
    assert.equal(missingEnv.data.error.code, "BAD_ARGS");

    for (const cmd of ["verify", "handoff"]) {
      const res = runCmd(FF_BIN, [cmd]);
      assert.equal(res.status, 3);
      const env = parseEnvelope(res);
      assert.equal(env.ok, false);
      assert.equal(env.command, cmd);
      assert.equal(env.data.error.code, "NOT_IMPLEMENTED_IN_MILESTONE");
      assert.equal(env.data.availability, "UNAVAILABLE_IN_MILESTONE");
    }
  });
});
