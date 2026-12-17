import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

import { getCapabilities } from "../../skills/formforge/scripts/lib/core/config.mjs";
import { getAdapter } from "../../skills/formforge/scripts/lib/compiler/adapters.mjs";
import * as vanillaAdapter from "../../skills/formforge/assets/kit/adapters/vanilla/adapter.mjs";
import { EXIT_CODES } from "../../skills/formforge/scripts/lib/core/errors.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");
const CLI = path.join(REPO_ROOT, "skills/formforge/scripts/formforge.mjs");

function runCli(args) {
  return spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8" });
}

function setupBrief(dir, stack, id = `contract-${stack}`) {
  const briefPath = path.join(dir, "brief.json");
  fs.writeFileSync(
    briefPath,
    JSON.stringify({
      id,
      rawBrief: `Build a telemetry console in ${stack} where engineers inspect route metrics.`,
      primaryUserTask: "Inspect route metrics",
      stack,
    }),
  );
  return briefPath;
}

describe("M15 Adapter Honesty, Verification Tiering & Gate Contracts", () => {
  it("aligns capabilities.json with every adapter capabilities() export and forbids vanillaAdapter.build reuse", () => {
    const caps = getCapabilities().adapters;
    for (const name of ["vanilla", "react", "next", "vue", "svelte", "astro"]) {
      const policySpec = caps[name];
      assert.ok(policySpec, `Missing capabilities.json entry for ${name}`);
      const adapter = getAdapter(name);
      const runtimeSpec = adapter.capabilities();

      assert.equal(runtimeSpec.name, name);
      assert.equal(runtimeSpec.status, policySpec.status);
      assert.equal(runtimeSpec.build, policySpec.build);
      assert.equal(runtimeSpec.verificationMode, policySpec.verificationMode);
      assert.equal(runtimeSpec.nativeBuildSupported, policySpec.nativeBuildSupported);

      if (name === "vanilla") {
        assert.equal(policySpec.verificationMode, "native-build");
        assert.equal(policySpec.build, false);
      } else {
        assert.equal(policySpec.verificationMode, "sidecar-bundle");
        assert.equal(policySpec.build, false);
        assert.notEqual(adapter.build, vanillaAdapter.build, `${name}.build must not alias vanillaAdapter.build`);
        const buildOut = adapter.build(os.tmpdir());
        assert.equal(buildOut.verificationMode, "sidecar-bundle");
        assert.equal(buildOut.nativeBuildExecuted, false);
      }
    }
  });

  it("fails closed with exit 3 BLOCKED when --native-build is requested without framework toolchain", () => {
    for (const stack of ["react", "next", "vue", "svelte", "astro"]) {
      const proj = fs.mkdtempSync(path.join(os.tmpdir(), `ff-m15-blocked-${stack}-`));
      try {
        const briefPath = setupBrief(proj, stack);
        const runId = `nb-${stack}`;
        assert.equal(runCli(["init", "--project", proj, "--brief", briefPath, "--run", runId, "--json"]).status, 0);
        assert.equal(runCli(["plan", "--project", proj, "--run", runId, "--json"]).status, 0);
        assert.equal(runCli(["select", "--project", proj, "--run", runId, "--json"]).status, 0);

        const comp = runCli(["compile", "--project", proj, "--run", runId, "--native-build", "--json"]);
        assert.equal(comp.status, EXIT_CODES.BLOCKED, `Expected exit 3 BLOCKED for ${stack}, got ${comp.status}: ${comp.stderr}`);
        const err = JSON.parse(comp.stderr);
        assert.equal(err.code, "BLOCKED");
      } finally {
        fs.rmSync(proj, { recursive: true, force: true });
      }
    }
  });

  it("records truthful verificationMode and nativeBuildExecuted in manifest and gate.json across vanilla, sidecar, tampered, and native-toolchain runs", () => {
    // 1. Vanilla: verificationMode=native-build, nativeBuildExecuted=false
    {
      const proj = fs.mkdtempSync(path.join(os.tmpdir(), "ff-m15-vanilla-"));
      try {
        const briefPath = setupBrief(proj, "vanilla");
        const runId = "r-vanilla";
        assert.equal(runCli(["init", "--project", proj, "--brief", briefPath, "--run", runId, "--json"]).status, 0);
        assert.equal(runCli(["plan", "--project", proj, "--run", runId, "--json"]).status, 0);
        assert.equal(runCli(["select", "--project", proj, "--run", runId, "--json"]).status, 0);
        const comp = JSON.parse(runCli(["compile", "--project", proj, "--run", runId, "--json"]).stdout);
        assert.equal(comp.verificationMode, "native-build");
        assert.equal(comp.nativeBuildExecuted, false);

        runCli(["audit", "--project", proj, "--run", runId, "--all", "--json"]);
        const gateRes = runCli(["gate", "--project", proj, "--run", runId, "--allow-limitations", "--json"]);
        assert.equal(gateRes.status, 0, gateRes.stderr || gateRes.stdout);
        const gate = JSON.parse(gateRes.stdout);
        assert.equal(gate.verificationMode, "native-build");
        assert.equal(gate.nativeBuildExecuted, false);
      } finally {
        fs.rmSync(proj, { recursive: true, force: true });
      }
    }

    // 2. Sidecar (next without next binary) + tampered manifest guard
    {
      const proj = fs.mkdtempSync(path.join(os.tmpdir(), "ff-m15-sidecar-"));
      try {
        const briefPath = setupBrief(proj, "next");
        const runId = "r-next";
        assert.equal(runCli(["init", "--project", proj, "--brief", briefPath, "--run", runId, "--json"]).status, 0);
        assert.equal(runCli(["plan", "--project", proj, "--run", runId, "--json"]).status, 0);
        assert.equal(runCli(["select", "--project", proj, "--run", runId, "--json"]).status, 0);
        const comp = JSON.parse(runCli(["compile", "--project", proj, "--run", runId, "--json"]).stdout);
        assert.equal(comp.verificationMode, "sidecar-bundle");
        assert.equal(comp.nativeBuildExecuted, false);

        runCli(["audit", "--project", proj, "--run", runId, "--all", "--json"]);
        const gateRes = runCli(["gate", "--project", proj, "--run", runId, "--allow-limitations", "--json"]);
        assert.equal(gateRes.status, 0, gateRes.stderr || gateRes.stdout);
        const gate = JSON.parse(gateRes.stdout);
        assert.equal(gate.verificationMode, "sidecar-bundle");
        assert.equal(gate.nativeBuildExecuted, false);

        // Tamper build/manifest.json to falsely claim nativeBuildExecuted: true with static-vanilla / sidecar-bundle
        const manifestPath = path.join(proj, `.formforge/runs/${runId}/build/manifest.json`);
        const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
        manifest.buildMode = "static-vanilla";
        manifest.nativeBuildExecuted = true;
        fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

        const tamperedGateRes = runCli(["gate", "--project", proj, "--run", runId, "--allow-limitations", "--json"]);
        assert.equal(tamperedGateRes.status, EXIT_CODES.RULE_FAILURE);
        const tamperedGate = JSON.parse(tamperedGateRes.stdout);
        assert.equal(tamperedGate.nativeBuildExecuted, false);
        assert.equal(tamperedGate.decision, "REJECTED");
      } finally {
        fs.rmSync(proj, { recursive: true, force: true });
      }
    }

    // 3. Stubbed native toolchain (node_modules/.bin/vite) runs native build & sets nativeBuildExecuted=true
    {
      const proj = fs.mkdtempSync(path.join(os.tmpdir(), "ff-m15-native-"));
      try {
        const binDir = path.join(proj, "node_modules/.bin");
        fs.mkdirSync(binDir, { recursive: true });
        const viteStub = path.join(binDir, "vite");
        fs.writeFileSync(viteStub, "#!/bin/sh\necho 'stub vite build' > dist/.vite-built\nexit 0\n");
        fs.chmodSync(viteStub, 0o755);

        const briefPath = setupBrief(proj, "vue");
        const runId = "r-vue-native";
        assert.equal(runCli(["init", "--project", proj, "--brief", briefPath, "--run", runId, "--json"]).status, 0);
        assert.equal(runCli(["plan", "--project", proj, "--run", runId, "--json"]).status, 0);
        assert.equal(runCli(["select", "--project", proj, "--run", runId, "--json"]).status, 0);
        const compRes = runCli(["compile", "--project", proj, "--run", runId, "--native-build", "--json"]);
        assert.equal(compRes.status, 0, compRes.stderr || compRes.stdout);
        const comp = JSON.parse(compRes.stdout);
        assert.equal(comp.verificationMode, "native-build");
        assert.equal(comp.nativeBuildExecuted, true);
        assert.equal(fs.existsSync(path.join(proj, "dist/.vite-built")), true);

        runCli(["audit", "--project", proj, "--run", runId, "--all", "--json"]);
        const gateRes = runCli(["gate", "--project", proj, "--run", runId, "--allow-limitations", "--json"]);
        assert.equal(gateRes.status, 0, gateRes.stderr || gateRes.stdout);
        const gate = JSON.parse(gateRes.stdout);
        assert.equal(gate.verificationMode, "native-build");
        assert.equal(gate.nativeBuildExecuted, true);
      } finally {
        fs.rmSync(proj, { recursive: true, force: true });
      }
    }
  });
});
