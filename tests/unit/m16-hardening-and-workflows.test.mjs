import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

import { evaluateHook } from "../../skills/formforge/scripts/hook.mjs";
import { evaluateGate } from "../../skills/formforge/scripts/lib/lifecycle/gate.mjs";
import { getCatalogItemById, loadAllCatalogItems } from "../../skills/formforge/scripts/lib/catalog/load.mjs";
import { buildTokenSystem } from "../../skills/formforge/scripts/lib/tokens/export.mjs";
import { contrastRatio } from "../../skills/formforge/assets/kit/primitives/shared.mjs";
import { EXIT_CODES } from "../../skills/formforge/scripts/lib/core/errors.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");
const CLI = path.join(REPO_ROOT, "skills/formforge/scripts/formforge.mjs");

function runCli(args, opts = {}) {
  return spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", ...opts });
}

describe("M16 Four-Phase Hardening, Cleanup & Workflows", () => {
  it("Phase 1: hook.mjs parses stdin JSON, honors stop_hook_active, resolves relative paths, and stop.mjs is removed", () => {
    assert.equal(fs.existsSync(path.join(REPO_ROOT, "adapters/stop.mjs")), false);

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ff-m16-hook-"));
    try {
      const rDir = path.join(tmp, ".formforge/runs/r1");
      fs.mkdirSync(rDir, { recursive: true });
      fs.writeFileSync(path.join(tmp, ".formforge/state.json"), JSON.stringify({ schemaVersion: "5.0.0", activeRunId: "r1", state: "NEW" }));

      // stop_hook_active: true bypasses hook blocking
      const bypass = evaluateHook(tmp, { FORMFORGE_PROVIDER: "claude" }, { stop_hook_active: true, cwd: tmp });
      assert.equal(bypass.decision, "STOP_HOOK_ACTIVE_BYPASS");
      assert.equal(bypass.output, null);
      assert.equal(bypass.exitCode, 0);

      // Relative script invocation + stdin JSON
      const relHook = path.relative(REPO_ROOT, path.join(REPO_ROOT, "skills/formforge/scripts/hook.mjs"));
      const activeCli = spawnSync(process.execPath, [relHook], {
        cwd: REPO_ROOT,
        input: JSON.stringify({ cwd: tmp, stop_hook_active: false }),
        env: { ...process.env, FORMFORGE_PROVIDER: "claude" },
        encoding: "utf8",
      });
      assert.equal(activeCli.status, 0);
      assert.equal(JSON.parse(activeCli.stdout).decision, "block");

      const bypassCli = spawnSync(process.execPath, [relHook], {
        cwd: REPO_ROOT,
        input: JSON.stringify({ cwd: tmp, stop_hook_active: true }),
        env: { ...process.env, FORMFORGE_PROVIDER: "claude" },
        encoding: "utf8",
      });
      assert.equal(bypassCli.status, 0);
      assert.equal(bypassCli.stdout.trim(), "");
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("Phase 1: cmp-buttons-destructive passes >= 4.5:1 contrast, standardizes --ff-danger, and root package.json sets engines & workspaces", () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
    assert.equal(pkg.engines?.node, ">=22.0.0");
    assert.deepEqual(pkg.workspaces, ["skills/formforge", "studio"]);
    assert.equal(pkg.dependencies, undefined);

    const item = getCatalogItemById("cmp-buttons-destructive");
    const css = fs.readFileSync(path.join(item._absDir, "implementation/component.css"), "utf8");
    assert.equal(css.includes("--ff-danger:"), true);
    assert.equal(css.includes("--ff-danger-on:"), true);
    assert.equal(css.includes("#111317"), false);

    const tokens = buildTokenSystem([], { traits: { density: 0.5, technicality: 0.5 } });
    assert.ok(tokens.contrastChecks.dangerOnContrast >= 4.5);
    assert.ok(contrastRatio("#ffffff", "#b91c1c") >= 4.5);
    assert.ok(contrastRatio("#111317", "#f87171") >= 4.5);
    assert.equal(tokens.css.includes("--ff-danger:"), true);
    assert.equal(tokens.css.includes("--ff-danger-on:"), true);
  });

  it("Phase 2 & 3: dead files removed, 0 broken rule pointers, and gate wires iconCount/diagramCount/LEARN-001", async () => {
    for (const removed of ["research", "benchmarks/v4", "benchmarks/briefs/v3-assertions.json", "skills/formforge/scripts/lib/evolution"]) {
      assert.equal(fs.existsSync(path.join(REPO_ROOT, removed)), false, `${removed} should be deleted`);
    }

    const rules = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "skills/formforge/assets/policy/rules.json"), "utf8")).rules;
    for (const r of rules) {
      assert.equal(fs.existsSync(path.join(REPO_ROOT, r.positiveTest.split("#")[0])), true, `${r.id} broken positiveTest`);
      assert.equal(fs.existsSync(path.join(REPO_ROOT, r.negativeTest.split("#")[0])), true, `${r.id} broken negativeTest`);
    }

    // Verify gate.mjs fails closed on MED-001 when visual/icons fails (even if visual/media is NOT_APPLICABLE)
    // and enforces LEARN-001 when isBenchmark is true
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ff-m16-gate-"));
    try {
      const rDir = path.join(tmp, ".formforge/runs/g1");
      fs.mkdirSync(path.join(rDir, "plan"), { recursive: true });
      fs.mkdirSync(path.join(rDir, "reports"), { recursive: true });
      fs.writeFileSync(path.join(rDir, "run.json"), JSON.stringify({ schemaVersion: "5.0.0", runId: "g1", mode: "benchmark", workflow: "build", isBenchmark: true }));
      fs.writeFileSync(path.join(rDir, "plan/brief.json"), JSON.stringify({ id: "b1", domain: "ai", experienceArchetype: "application", motionProfile: "quiet", routes: [{ id: "home", path: "/" }] }));
      fs.writeFileSync(
        path.join(rDir, "reports/findings.json"),
        JSON.stringify({
          findings: [
            { ruleId: "MED-001", inspectorId: "visual/media", status: "NOT_APPLICABLE", observed: { reason: "No <img>" } },
            { ruleId: "MED-001", inspectorId: "visual/icons", status: "FAIL", observed: { svgCount: 2, badIcons: ["svg"] }, expected: "Aria labels", correctionHint: "Add aria-label" },
            { ruleId: "MED-001", inspectorId: "behavior/diagrams", status: "NOT_APPLICABLE", observed: { reason: "No diagrams" } },
            { ruleId: "LEARN-001", inspectorId: "static/artifacts", status: "FAIL", observed: { issues: ["Holdout tuning forbidden"] }, expected: "Holdout integrity", correctionHint: "Remove holdout tuning" },
          ],
        }),
      );

      const gate = await evaluateGate({ projectRoot: tmp, runId: "g1", isBenchmark: true });
      assert.equal(gate.decision, "REJECTED");
      assert.ok(gate.reasons.some((r) => r.includes("MED-001")));
      assert.ok(gate.reasons.some((r) => r.includes("LEARN-001")));
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("Phase 4: curated 42-component catalog has 0 #ff-log, and extract-design/critique/refine/repair/learn/review/detect --sarif work end-to-end", () => {
    const items = loadAllCatalogItems({ includeAllStatuses: true });
    const comps = items.filter((x) => x.category === "components");
    assert.equal(comps.length, 42);
    for (const c of comps) {
      for (const rel of c.implementationEntries || []) {
        const txt = fs.readFileSync(path.join(c._absDir, rel), "utf8");
        assert.equal(txt.includes("ff-log"), false, `Unexpected #ff-log in ${c.id}/${rel}`);
      }
    }

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ff-m16-cli-"));
    try {
      fs.mkdirSync(path.join(tmp, "src/components"), { recursive: true });
      const cleanCss = path.join(tmp, "src/tokens.css");
      const badHtml = path.join(tmp, "src/components/bad.html");
      const badCss = path.join(tmp, "src/components/bad.css");
      fs.writeFileSync(cleanCss, `:root { --ff-accent: #1d4ed8; --ff-danger: #b91c1c; --ff-radius: 8px; }\nbody { font-family: system-ui, sans-serif; color: #16181a; }\n`);
      fs.writeFileSync(badHtml, `<main><img src="a.png"><p>Lorem ipsum</p><button onclick="document.getElementById('ff-log')">Go</button></main>\n`);
      fs.writeFileSync(badCss, `.btn { border-radius: 0px; outline: none; transition: transform 120ms ease; }\n`);

      // 1. extract-design -> DESIGN.md
      const extRes = runCli(["extract-design", "--project", tmp, "--json"]);
      assert.equal(extRes.status, 0, extRes.stderr || extRes.stdout);
      const extJson = JSON.parse(extRes.stdout);
      assert.equal(fs.existsSync(extJson.outPath), true);
      const designMd = fs.readFileSync(extJson.outPath, "utf8");
      assert.ok(designMd.includes("--ff-accent"));

      // 2. critique -> flags issues
      const critRes = runCli(["critique", "--project", tmp, "--json"]);
      assert.equal(critRes.status, 0, critRes.stderr || critRes.stdout);
      const critJson = JSON.parse(critRes.stdout);
      assert.equal(critJson.ok, false);
      assert.ok(critJson.summary.errors >= 2);

      // 3. detect --sarif -> exit 1 with valid SARIF 2.1.0 on bad files, exit 0 on clean file
      const sarifRes = runCli(["detect", "--target", tmp, "--sarif"]);
      assert.equal(sarifRes.status, EXIT_CODES.RULE_FAILURE);
      const sarif = JSON.parse(sarifRes.stdout);
      assert.equal(sarif.version, "2.1.0");
      const ruleIds = new Set(sarif.runs[0].results.map((r) => r.ruleId));
      assert.ok(ruleIds.has("UI-002"));
      assert.ok(ruleIds.has("A11Y-001"));
      assert.ok(ruleIds.has("CPY-001"));
      assert.ok(ruleIds.has("REF-002"));
      assert.ok(ruleIds.has("MOT-002"));

      const cleanDetect = runCli(["detect", "--target", cleanCss, "--sarif"]);
      assert.equal(cleanDetect.status, 0);
      assert.equal(JSON.parse(cleanDetect.stdout).runs[0].results.length, 0);

      // 4. refine (scoped surgery)
      const patchPath = path.join(tmp, "patch.json");
      fs.writeFileSync(patchPath, JSON.stringify([{ file: "src/components/bad.html", target: "Lorem ipsum", replacement: "Verified operational status" }]));
      const refRes = runCli(["refine", "--project", tmp, "--files", "src/components/bad.html", "--patch-file", patchPath, "--json"]);
      assert.equal(refRes.status, 0, refRes.stderr || refRes.stdout);
      assert.ok(fs.readFileSync(badHtml, "utf8").includes("Verified operational status"));

      // 5. repair + learn + review calibrate
      const rDir = path.join(tmp, ".formforge/runs/r-m16");
      fs.mkdirSync(rDir, { recursive: true });
      fs.writeFileSync(path.join(tmp, ".formforge/state.json"), JSON.stringify({ schemaVersion: "5.0.0", activeRunId: "r-m16", state: "REJECTED" }));
      fs.writeFileSync(path.join(rDir, "gate.json"), JSON.stringify({ state: "REJECTED", round: 0, reasons: [] }));
      const repRes = runCli(["repair", "--project", tmp, "--run", "r-m16", "--reason", "Fix copy", "--json"]);
      assert.equal(repRes.status, 0, repRes.stderr || repRes.stdout);
      assert.equal(JSON.parse(repRes.stdout).round, 1);

      const lrnRes = runCli(["learn", "record", "--project", tmp, "--kind", "positive", "--data", JSON.stringify({ id: "p1", note: "AA danger token" }), "--json"]);
      assert.equal(lrnRes.status, 0, lrnRes.stderr || lrnRes.stdout);
      assert.equal(JSON.parse(lrnRes.stdout).positiveMechanisms.length, 1);

      const calRes = runCli(["review", "calibrate", "--json"]);
      assert.equal(calRes.status, 0, calRes.stderr || calRes.stdout);
      assert.equal(JSON.parse(calRes.stdout).calibration.allPassed, true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
