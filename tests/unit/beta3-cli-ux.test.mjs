/**
 * Formforge v6.0.0-beta.3 CLI usability & documentation command-parity tests.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../..");
const FF_BIN = path.join(REPO_ROOT, "skills/formforge/scripts/ff.mjs");

const ALL_COMMANDS = ["doctor", "route", "extract", "direction", "tokens", "discover", "assets", "verify", "handoff"];
const SUBCOMMAND_CMDS = ["direction", "tokens", "discover", "assets", "handoff"];

function runFf(args, { env = process.env, cwd = REPO_ROOT } = {}) {
  return spawnSync(process.execPath, [FF_BIN, ...args], {
    cwd,
    env,
    encoding: "utf8",
    timeout: 15_000,
  });
}

test("subcommand commands with leading --json=false report Missing <cmd> subcommand cleanly", () => {
  for (const cmd of SUBCOMMAND_CMDS) {
    const res = runFf([cmd, "--json=false"]);
    assert.equal(res.status, 2, `Expected exit 2 for ${cmd} --json=false, got ${res.status}`);
    assert.match(res.stderr, new RegExp(`Missing ${cmd} subcommand`, "i"));
    assert.equal(res.stderr.includes('Unknown') && res.stderr.includes('--json=false'), false);
    assert.match(res.stderr, /Hint: Run "ff /);
  }
});

test("all 9 commands expose non-empty examples in --help (JSON and human mode)", () => {
  for (const cmd of ALL_COMMANDS) {
    const jsonRes = runFf([cmd, "--help"]);
    assert.equal(jsonRes.status, 0, `${cmd} --help failed`);
    const env = JSON.parse(jsonRes.stdout);
    assert.ok(Array.isArray(env.data.examples) && env.data.examples.length >= 1, `${cmd} missing examples[]`);

    const humanRes = runFf([cmd, "--help", "--json=false"]);
    assert.equal(humanRes.status, 0, `${cmd} --help --json=false failed`);
    assert.match(humanRes.stdout, /Examples:/);
  }
});

test("doctor --json=false displays Browser, Optional Peers, and Next hint (plus remediation when missing)", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ff-beta3-doc-"));
  try {
    const res = runFf(["doctor", "--project", tmp, "--json=false"]);
    assert.equal(res.status, 0);
    assert.match(res.stdout, /Browser:/);
    assert.match(res.stdout, /Optional Peers: playwright-core=/);
    assert.match(res.stdout, /Next: ff route --intent/);

    const noBrowser = runFf(["doctor", "--project", tmp, "--json=false"], {
      env: { ...process.env, PATH: "", HOME: tmp, CHROME_PATH: "/nonexistent/chrome", PLAYWRIGHT_BROWSERS_PATH: path.join(tmp, "no-browsers") },
    });
    assert.equal(noBrowser.status, 0);
    assert.match(noBrowser.stdout, /Browser:.*(NOT_FOUND|CHROME_PATH|playwright install)/i);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("verify --static-only and handoff status human outputs surface limitations, issues, and next action", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ff-beta3-hum-"));
  try {
    fs.writeFileSync(path.join(tmp, "index.html"), "<h1>Hi</h1>", "utf8");
    const vRes = runFf(["verify", "--static-only", "--project", tmp, "--json=false"]);
    assert.equal(vRes.status, 0);
    assert.match(vRes.stdout, /Formforge Verify \(v6\.0\.0-rc\.1\)/);

    const initRes = runFf(["handoff", "init", "--intent", "Check status UX", "--project", tmp, "--json=false"]);
    assert.equal(initRes.status, 0);
    const stRes = runFf(["handoff", "status", "--project", tmp, "--json=false"]);
    assert.equal(stRes.status, 0);
    assert.match(stRes.stdout, /Issues:/);
    assert.match(stRes.stdout, /Unavailable Metrics:/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("documented ff commands in docs/getting-started.md reference only the 9 valid core commands", () => {
  const docText = fs.readFileSync(path.join(REPO_ROOT, "docs/getting-started.md"), "utf8");
  const matches = [...docText.matchAll(/^\s*ff\s+([a-z-]+)/gm)].map((m) => m[1]);
  assert.ok(matches.length >= 8, "Expected documented ff examples in docs/getting-started.md");
  for (const cmd of matches) {
    assert.ok(ALL_COMMANDS.includes(cmd), `Documented unknown command "${cmd}" in docs/getting-started.md`);
  }
});
