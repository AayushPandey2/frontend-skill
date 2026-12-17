import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { validateEnvelope } from "../../skills/formforge/scripts/lib/core/schema.mjs";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TEST_DIR, "../..");
const FF_BIN = path.join(REPO_ROOT, "skills/formforge/scripts/ff.mjs");
const ROOT_FORWARDER = path.join(REPO_ROOT, "scripts/formforge.mjs");

const UNAVAILABLE_COMMANDS = {
  verify: "v6.0.0-alpha.5",
  handoff: "v6.0.0-alpha.6",
};

function runSubprocess(entry, args, cwd = REPO_ROOT) {
  return spawnSync(process.execPath, [entry, ...args], {
    cwd,
    encoding: "utf8",
  });
}

function parseAndValidateEnvelope(res) {
  const trimmed = (res.stdout || "").trim();
  const lines = trimmed ? trimmed.split("\n") : [];
  assert.equal(lines.length, 1, `Expected 1 JSON line on stdout, got ${lines.length}: ${res.stdout}`);
  const env = JSON.parse(lines[0]);
  const check = validateEnvelope(env);
  assert.equal(check.valid, true, `Envelope v1.1.0 validation failed: ${JSON.stringify(check.errors)}`);
  assert.equal(env.exitCode, res.status, `Envelope exitCode (${env.exitCode}) must match child status (${res.status})`);
  return env;
}

describe("Formforge v6.0.0-alpha.1 CLI foundation integration (compatible with alpha.2)", () => {
  for (const [label, entry] of [
    ["portable CLI (skills/formforge/scripts/ff.mjs)", FF_BIN],
    ["root forwarder (scripts/formforge.mjs)", ROOT_FORWARDER],
  ]) {
    it(`${label}: handles --help, bare invocation, and --version in JSON mode`, () => {
      for (const args of [[], ["--help"]]) {
        const res = runSubprocess(entry, args);
        assert.equal(res.status, 0);
        assert.equal(res.stderr, "");
        const env = parseAndValidateEnvelope(res);
        assert.equal(env.ok, true);
        assert.equal(env.command, "help");
        assert.equal(env.data.version, "6.0.0-alpha.4");
        assert.equal(env.data.commands.length, 9);
      }

      const ver = runSubprocess(entry, ["--version"]);
      assert.equal(ver.status, 0);
      assert.equal(ver.stderr, "");
      const verEnv = parseAndValidateEnvelope(ver);
      assert.equal(verEnv.ok, true);
      assert.equal(verEnv.command, "version");
      assert.equal(verEnv.data.version, "6.0.0-alpha.4");
      assert.equal(verEnv.data.schemaVersion, "1.1.0");
    });

    it(`${label}: supports --json=false human-readable mode`, () => {
      const help = runSubprocess(entry, ["--help", "--json=false"]);
      assert.equal(help.status, 0);
      assert.equal(help.stderr, "");
      assert.match(help.stdout, /Formforge CLI v6\.0\.0-alpha\.4/);

      const ver = runSubprocess(entry, ["--version", "--json=false"]);
      assert.equal(ver.status, 0);
      assert.equal(ver.stderr, "");
      assert.match(ver.stdout, /6\.0\.0-alpha\.4/);

      const unavail = runSubprocess(entry, ["verify", "--json=false"]);
      assert.equal(unavail.status, 3);
      assert.equal(unavail.stdout, "");
      assert.match(unavail.stderr, /NOT_IMPLEMENTED_IN_MILESTONE/);
    });

    it(`${label}: returns BAD_ARGS (exit 2) for unknown commands and invalid flags`, () => {
      for (const args of [["unknown-cmd"], ["--not-a-flag"], ["--json=invalid"]]) {
        const res = runSubprocess(entry, args);
        assert.equal(res.status, 2);
        const env = parseAndValidateEnvelope(res);
        assert.equal(env.ok, false);
        assert.equal(env.data.error.code, "BAD_ARGS");
      }
    });

    it(`${label}: returns NOT_IMPLEMENTED_IN_MILESTONE (exit 3) for unavailable future commands`, () => {
      for (const [cmd, milestone] of Object.entries(UNAVAILABLE_COMMANDS)) {
        const res = runSubprocess(entry, [cmd]);
        assert.equal(res.status, 3);
        assert.equal(res.stderr, "");
        const env = parseAndValidateEnvelope(res);
        assert.equal(env.ok, false);
        assert.equal(env.command, cmd);
        assert.equal(env.data.error.code, "NOT_IMPLEMENTED_IN_MILESTONE");
        assert.equal(env.data.availability, "UNAVAILABLE_IN_MILESTONE");
        assert.equal(env.data.plannedMilestone, milestone);
      }
    });
  }

  it("executes ff.mjs via symlink from an unrelated temporary working directory", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-alpha1-symlink-"));
    try {
      const linkPath = path.join(tmpDir, "ff-link.mjs");
      fs.symlinkSync(FF_BIN, linkPath);
      const res = runSubprocess(linkPath, ["--version"], tmpDir);
      assert.equal(res.status, 0);
      const env = parseAndValidateEnvelope(res);
      assert.equal(env.data.version, "6.0.0-alpha.4");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("importing ff.mjs as a library does not auto-execute runCli()", () => {
    const url = pathToFileURL(FF_BIN).href;
    const res = spawnSync(
      process.execPath,
      ["--input-type=module", "-e", `import * as cli from ${JSON.stringify(url)}; if (cli.CLI_VERSION !== "6.0.0-alpha.4") process.exit(9);`],
      { cwd: REPO_ROOT, encoding: "utf8" },
    );
    assert.equal(res.status, 0);
    assert.equal(res.stdout, "");
    assert.equal(res.stderr, "");
  });
});
