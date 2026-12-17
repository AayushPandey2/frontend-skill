import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");
const CLI = path.join(REPO_ROOT, "skills/formforge/scripts/formforge.mjs");

function runCli(args) {
  return spawnSync("node", [CLI, ...args], { encoding: "utf8" });
}

const EXPANDED = [
  { stack: "next", expectedFiles: ["app/layout.jsx", "app/page.jsx", "app/globals.css"] },
  { stack: "vue", expectedFiles: ["src/App.vue", "src/main.js", "src/tokens.css"] },
  { stack: "svelte", expectedFiles: ["src/App.svelte", "src/main.js", "src/tokens.css"] },
  { stack: "astro", expectedFiles: ["src/pages/index.astro", "src/styles/tokens.css"] },
];

describe("M14 Expanded Framework Adapters (next, vue, svelte, astro)", () => {
  for (const spec of EXPANDED) {
    it(`${spec.stack} scaffolds framework sources, audits sidecar bundle in Chromium, and records honest verificationMode`, () => {
      const proj = fs.mkdtempSync(path.join(os.tmpdir(), `ff-m14-${spec.stack}-`));
      try {
        const briefPath = path.join(proj, "brief.json");
        fs.writeFileSync(
          briefPath,
          JSON.stringify({
            id: `expanded-${spec.stack}`,
            rawBrief: `Build a scientific observatory portal in ${spec.stack} where engineers inspect sensor diagnostics.`,
            primaryUserTask: "Inspect sensor diagnostics",
            stack: spec.stack,
          }),
        );

        const runId = `exp-${spec.stack}`;
        assert.equal(runCli(["init", "--project", proj, "--brief", briefPath, "--run", runId, "--json"]).status, 0);
        assert.equal(runCli(["plan", "--project", proj, "--run", runId, "--json"]).status, 0);
        assert.equal(runCli(["select", "--project", proj, "--run", runId, "--json"]).status, 0);
        assert.equal(runCli(["compile", "--project", proj, "--run", runId, "--json"]).status, 0);

        for (const rel of spec.expectedFiles) {
          assert.equal(fs.existsSync(path.join(proj, rel)), true, `${spec.stack} missing expected file: ${rel}`);
        }

        const aud = runCli(["audit", "--project", proj, "--run", runId, "--all", "--json"]);
        assert.equal(aud.status, 3, aud.stderr || aud.stdout); // BLOCKED only by missing external visual review
        const audJson = JSON.parse(aud.stdout);
        assert.equal(audJson.summary.fail, 0, JSON.stringify(audJson.findings.filter((f) => f.status === "FAIL")));
        assert.equal(audJson.usageCoverage, 1);

        const gate = runCli(["gate", "--project", proj, "--run", runId, "--allow-limitations", "--json"]);
        assert.equal(gate.status, 0, gate.stderr || gate.stdout);
        const gateJson = JSON.parse(gate.stdout);
        assert.equal(gateJson.decision, "ACCEPTED_WITH_LIMITATIONS");
        assert.equal(gateJson.verificationMode, "sidecar-bundle");
        assert.equal(gateJson.nativeBuildExecuted, false);
      } finally {
        fs.rmSync(proj, { recursive: true, force: true });
      }
    });
  }
});
