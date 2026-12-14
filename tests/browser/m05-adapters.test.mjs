import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

import { SKILL_ROOT } from "../../skills/formforge/scripts/lib/core/paths.mjs";
import { validateDesignIr } from "../../skills/formforge/scripts/lib/compiler/validate.mjs";
import { getAdapter } from "../../skills/formforge/scripts/lib/compiler/adapters.mjs";
import { getThresholds } from "../../skills/formforge/scripts/lib/core/config.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require(path.join(SKILL_ROOT, "node_modules/playwright"));
const CLI = path.join(SKILL_ROOT, "scripts/formforge.mjs");

test("IR validation rejects cycles and unavailable adapters throw BLOCKED", () => {
  assert.throws(() => getAdapter("angular"), /unavailable/i);
  assert.throws(() => getAdapter("unknown-framework"), /unavailable/i);
  assert.throws(
    () =>
      validateDesignIr({
        schemaVersion: "5.0.0",
        runId: "r1",
        adapter: "vanilla",
        routes: [{ id: "home", path: "/" }],
        tokensRef: "plan/tokens.json",
        nodes: [
          { id: "a", parentId: "b", role: "main", tag: "main", region: "p", assetRef: null, contentRef: null, states: [], actions: [], accessibleName: "a" },
          { id: "b", parentId: "a", role: "section", tag: "section", region: "p", assetRef: null, contentRef: null, states: [], actions: [], accessibleName: "b" },
        ],
        stateGraph: {},
        motionGraph: {},
        accessibilityMap: {},
      }),
    /Cycle detected/,
  );
});

for (const stack of ["vanilla", "react"]) {
  test(`${stack} adapter compiles, blocks .formforge serving, and passes Playwright across all 5 widths`, async (t) => {
    const proj = mkdtempSync(path.join(tmpdir(), `ff-m05-${stack}-`));
    t.after(() => rmSync(proj, { recursive: true, force: true }));

    const briefPath = path.join(proj, "brief.json");
    fs.writeFileSync(
      briefPath,
      JSON.stringify({
        rawBrief: `Distributed AI telemetry studio for ${stack} verification. Inspect trace route.`,
        stack,
      }),
    );

    const runId = `run-${stack}`;
    for (const args of [
      ["init", "--project", proj, "--run", runId, "--brief", briefPath, "--json"],
      ["plan", "--project", proj, "--run", runId, "--json"],
      ["select", "--project", proj, "--run", runId, "--json"],
      ["compile", "--project", proj, "--run", runId, "--dry-run", "--json"],
    ]) {
      const r = spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8" });
      assert.equal(r.status, 0, `${args.join(" ")} failed: ${r.stderr}`);
    }
    assert.ok(!fs.existsSync(path.join(proj, "dist/index.html")), "dry-run must not emit files");

    const comp = spawnSync(process.execPath, [CLI, "compile", "--project", proj, "--run", runId, "--json"], { encoding: "utf8" });
    assert.equal(comp.status, 0, comp.stderr);
    assert.ok(fs.existsSync(path.join(proj, "dist/index.html")));
    assert.ok(fs.existsSync(path.join(proj, ".formforge/runs", runId, "build/manifest.json")));

    const adapter = getAdapter(stack);
    const srv = await adapter.serve(proj);
    const browser = await chromium.launch({ headless: true });
    t.after(async () => {
      await browser.close();
      await srv.close();
    });

    const forbidden = await fetch(`${srv.baseUrl}/.formforge/state.json`);
    assert.equal(forbidden.status, 403);

    const thresholds = getThresholds();
    for (const width of thresholds.viewports) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await page.goto(srv.baseUrl, { waitUntil: "networkidle" });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(overflow <= thresholds.horizontalOverflowTolerancePx, `${stack} overflow ${overflow}px at width ${width}`);
      const trigger = page.locator("[data-ff-trigger]");
      await trigger.waitFor({ state: "visible" });
      await trigger.click();
      const visible = await page.locator("#ff-result").isVisible();
      assert.equal(visible, true, `${stack} click failed to reveal #ff-result at ${width}`);
      assert.deepEqual(errors, [], `${stack} page errors: ${errors.join("; ")}`);
      await page.close();
    }
  });
}
