import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  CLI_VERSION,
  COMMAND_AVAILABILITY,
  COMMAND_REGISTRY,
  runCli,
} from "../../skills/formforge/scripts/ff.mjs";
import { validateEnvelope } from "../../skills/formforge/scripts/lib/core/schema.mjs";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TEST_DIR, "../..");
const FF_BIN = path.join(REPO_ROOT, "skills/formforge/scripts/ff.mjs");
const ROOT_FORWARDER = path.join(REPO_ROOT, "scripts/formforge.mjs");

function createCaptureStreams() {
  let stdout = "";
  let stderr = "";
  return {
    streams: {
      stdout: { write: (chunk) => { stdout += String(chunk); } },
      stderr: { write: (chunk) => { stderr += String(chunk); } },
    },
    getStdout: () => stdout,
    getStderr: () => stderr,
  };
}

function parseSingleEnvelope(rawStdout) {
  const trimmed = rawStdout.trim();
  const lines = trimmed.split("\n");
  assert.equal(lines.length, 1, `Expected exactly 1 JSON line on stdout, got ${lines.length}: ${rawStdout}`);
  const parsed = JSON.parse(lines[0]);
  const check = validateEnvelope(parsed);
  assert.equal(check.valid, true, `Envelope validation failed: ${JSON.stringify(check.errors)}`);
  return parsed;
}

describe("CLI dispatcher (ff.mjs & scripts/formforge.mjs)", () => {
  it("exports exact CLI_VERSION, COMMAND_AVAILABILITY, and 9 planned commands in COMMAND_REGISTRY", () => {
    assert.equal(CLI_VERSION, "6.0.0-alpha.4");
    assert.deepEqual(COMMAND_AVAILABILITY, {
      IMPLEMENTED: "IMPLEMENTED",
      LEGACY_COMPATIBLE: "LEGACY_COMPATIBLE",
      UNAVAILABLE_IN_MILESTONE: "UNAVAILABLE_IN_MILESTONE",
      ENVIRONMENT_BLOCKED: "ENVIRONMENT_BLOCKED",
    });

    const expectedMilestones = {
      doctor: { milestone: "v6.0.0-alpha.2", implemented: true },
      route: { milestone: "v6.0.0-alpha.2", implemented: true },
      extract: { milestone: "v6.0.0-alpha.2", implemented: true },
      direction: { milestone: "v6.0.0-alpha.3", implemented: true },
      tokens: { milestone: "v6.0.0-alpha.3", implemented: true },
      discover: { milestone: "v6.0.0-alpha.3", implemented: true },
      assets: { milestone: "v6.0.0-alpha.4", implemented: true },
      verify: { milestone: "v6.0.0-alpha.5", implemented: false },
      handoff: { milestone: "v6.0.0-alpha.6", implemented: false },
    };

    assert.deepEqual(Object.keys(COMMAND_REGISTRY), Object.keys(expectedMilestones));
    for (const [name, spec] of Object.entries(expectedMilestones)) {
      const entry = COMMAND_REGISTRY[name];
      assert.equal(entry.name, name);
      assert.equal(entry.plannedMilestone, spec.milestone);
      assert.equal(typeof entry.summary, "string");
      if (spec.implemented) {
        assert.equal(entry.availability, COMMAND_AVAILABILITY.IMPLEMENTED);
        assert.equal(typeof entry.loader, "function");
      } else {
        assert.equal(entry.availability, COMMAND_AVAILABILITY.UNAVAILABLE_IN_MILESTONE);
        assert.equal(entry.loader, null);
      }
    }
  });

  it("handles --help, bare invocation, and --version in JSON mode", async () => {
    for (const argv of [[], ["--help"]]) {
      const cap = createCaptureStreams();
      const code = await runCli(argv, cap.streams);
      assert.equal(code, 0);
      assert.equal(cap.getStderr(), "");
      const env = parseSingleEnvelope(cap.getStdout());
      assert.equal(env.ok, true);
      assert.equal(env.exitCode, 0);
      assert.equal(env.command, "help");
      assert.equal(env.data.commands.length, 9);
    }

    const capVer = createCaptureStreams();
    const verCode = await runCli(["--version"], capVer.streams);
    assert.equal(verCode, 0);
    const verEnv = parseSingleEnvelope(capVer.getStdout());
    assert.equal(verEnv.ok, true);
    assert.equal(verEnv.command, "version");
    assert.equal(verEnv.data.version, "6.0.0-alpha.4");
  });

  it("supports --json=false human-readable output", async () => {
    const capHelp = createCaptureStreams();
    const helpCode = await runCli(["--help", "--json=false"], capHelp.streams);
    assert.equal(helpCode, 0);
    assert.match(capHelp.getStdout(), /Formforge CLI v6\.0\.0-alpha\.4/);
    assert.match(capHelp.getStdout(), /doctor/);
    assert.equal(capHelp.getStderr(), "");

    const capVer = createCaptureStreams();
    const verCode = await runCli(["--version", "--json=false"], capVer.streams);
    assert.equal(verCode, 0);
    assert.match(capVer.getStdout(), /6\.0\.0-alpha\.4/);

    const capErr = createCaptureStreams();
    const errCode = await runCli(["verify", "--json=false"], capErr.streams);
    assert.equal(errCode, 3);
    assert.equal(capErr.getStdout(), "");
    assert.match(capErr.getStderr(), /NOT_IMPLEMENTED_IN_MILESTONE/);
    assert.match(capErr.getStderr(), /v6\.0\.0-alpha\.5/);
  });

  it("returns BAD_ARGS (exitCode 2) for unknown commands and invalid flags", async () => {
    for (const argv of [["nonexistent"], ["--unknown-flag"], ["--json=maybe"]]) {
      const cap = createCaptureStreams();
      const code = await runCli(argv, cap.streams);
      assert.equal(code, 2);
      const env = parseSingleEnvelope(cap.getStdout());
      assert.equal(env.ok, false);
      assert.equal(env.exitCode, 2);
      assert.equal(env.data.error.code, "BAD_ARGS");
    }
  });

  it("returns NOT_IMPLEMENTED_IN_MILESTONE (exitCode 3) for the 2 unavailable future commands", async () => {
    for (const [name, entry] of Object.entries(COMMAND_REGISTRY)) {
      if (entry.availability !== COMMAND_AVAILABILITY.UNAVAILABLE_IN_MILESTONE) continue;
      const cap = createCaptureStreams();
      const code = await runCli([name], cap.streams);
      assert.equal(code, 3);
      assert.equal(cap.getStderr(), "");
      const env = parseSingleEnvelope(cap.getStdout());
      assert.equal(env.ok, false);
      assert.equal(env.exitCode, 3);
      assert.equal(env.command, name);
      assert.equal(env.data.error.code, "NOT_IMPLEMENTED_IN_MILESTONE");
      assert.equal(env.data.availability, COMMAND_AVAILABILITY.UNAVAILABLE_IN_MILESTONE);
      assert.equal(env.data.plannedMilestone, entry.plannedMilestone);
    }
  });

  it("executes cleanly as a subprocess via ff.mjs, symlinked ff.mjs, and scripts/formforge.mjs", (t) => {
    const direct = spawnSync(process.execPath, [FF_BIN, "--version"], { encoding: "utf8" });
    assert.equal(direct.status, 0);
    assert.equal(direct.stderr, "");
    const directEnv = parseSingleEnvelope(direct.stdout);
    assert.equal(directEnv.data.version, "6.0.0-alpha.4");

    const forwarder = spawnSync(process.execPath, [ROOT_FORWARDER, "verify"], { encoding: "utf8" });
    assert.equal(forwarder.status, 3);
    assert.equal(forwarder.stderr, "");
    const forwarderEnv = parseSingleEnvelope(forwarder.stdout);
    assert.equal(forwarderEnv.command, "verify");
    assert.equal(forwarderEnv.data.error.code, "NOT_IMPLEMENTED_IN_MILESTONE");
    assert.equal(forwarderEnv.data.plannedMilestone, "v6.0.0-alpha.5");

    // Verify symlink execution guard via fs.realpathSync
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-symlink-"));
    t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));
    const linkPath = path.join(tmpDir, "ff-link.mjs");
    fs.symlinkSync(FF_BIN, linkPath);
    const viaLink = spawnSync(process.execPath, [linkPath, "--version"], { encoding: "utf8" });
    assert.equal(viaLink.status, 0);
    const linkEnv = parseSingleEnvelope(viaLink.stdout);
    assert.equal(linkEnv.data.version, "6.0.0-alpha.4");

    // Verify importing ff.mjs does NOT execute CLI
    const importCheck = spawnSync(
      process.execPath,
      ["--input-type=module", "-e", `import { CLI_VERSION } from ${JSON.stringify(FF_BIN)}; if (CLI_VERSION !== "6.0.0-alpha.4") process.exit(9);`],
      { encoding: "utf8" },
    );
    assert.equal(importCheck.status, 0);
    assert.equal(importCheck.stdout, "");
    assert.equal(importCheck.stderr, "");
  });
});
