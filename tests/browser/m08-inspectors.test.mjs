import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL, fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");
const CLI = path.join(REPO_ROOT, "skills/formforge/scripts/formforge.mjs");

const { runAudit } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/audit/runner.mjs")).href
);
const { listInspectors } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/audit/registry.mjs")).href
);
const { withBrowserSession } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/browser/session.mjs")).href
);
const { measureDomSnapshot, trackBrowserSignalsInit } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/browser/measure.mjs")).href
);
const { inspectVisualGeometry } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/audit/visual/geometry.mjs")).href
);
const { getThresholds } = await import(
  pathToFileURL(path.join(REPO_ROOT, "skills/formforge/scripts/lib/core/config.mjs")).href
);

function runCli(args) {
  return spawnSync("node", [CLI, ...args], { encoding: "utf8" });
}

describe("M08 Browser Inspectors & Geometry Fixtures", () => {
  it("runs all 28 inspectors across 5 canonical viewports with real Chromium + axe-core + exact usage proof", async () => {
    assert.equal(listInspectors().length, 28);

    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "ff-m08-e2e-"));
    try {
      const briefPath = path.join(projectRoot, "brief.json");
      fs.writeFileSync(
        briefPath,
        JSON.stringify({
          id: "chronos-observatory",
          rawBrief: "Build an architectural observatory monograph for researchers to inspect live orbital windows and trigger telemetry reports.",
          primaryUserTask: "Trigger telemetry verification report",
          stack: "vanilla",
        }),
      );

      assert.equal(runCli(["init", "--project", projectRoot, "--brief", briefPath, "--run", "r1", "--json"]).status, 0);
      assert.equal(runCli(["plan", "--project", projectRoot, "--run", "r1", "--json"]).status, 0);
      assert.equal(runCli(["select", "--project", projectRoot, "--run", "r1", "--json"]).status, 0);
      assert.equal(runCli(["compile", "--project", projectRoot, "--run", "r1", "--json"]).status, 0);

      // Targeted deterministic subset via CLI returns exit code 0
      const detRes = runCli([
        "audit", "--project", projectRoot, "--run", "r1",
        "--inspect", "layout,geometry,color,type,background,usage,interactions,accessibility,responsive,performance,motion,capture,verify",
        "--json",
      ]);
      assert.equal(detRes.status, 0, detRes.stderr || detRes.stdout);
      const detJson = JSON.parse(detRes.stdout);
      assert.equal(detJson.usageCoverage, 1);
      assert.equal(detJson.summary.fail, 0);
      assert.equal(detJson.summary.blocked, 0);

      // Full --all run includes subjective review-gated inspectors which must honestly return BLOCKED (exit 3)
      const fullRes = runCli(["audit", "--project", projectRoot, "--run", "r1", "--all", "--json"]);
      assert.equal(fullRes.status, 3, fullRes.stderr || fullRes.stdout);
      const fullJson = JSON.parse(fullRes.stdout);
      assert.equal(fullJson.summary.fail, 0);
      assert.ok(fullJson.summary.blocked > 0);
      assert.equal(fullJson.usageCoverage, 1);

      const findings = JSON.parse(fs.readFileSync(fullJson.findingsPath, "utf8"));
      const blockedIds = new Set(findings.findings.filter((f) => f.status === "BLOCKED").map((f) => f.inspectorId));
      assert.deepEqual([...blockedIds].sort(), ["quality/originality", "visual/coherence"]);

      const coverage = JSON.parse(fs.readFileSync(fullJson.coveragePath, "utf8"));
      assert.deepEqual(coverage.auditedViewports, [320, 390, 768, 1024, 1440]);
      assert.equal(coverage.executedInspectors.length, 28);
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });

  it("visual/geometry enforces >=4px applicable corners while passing root, flat, separator, SVG, and joined exemptions", async () => {
    const thresholds = getThresholds();
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ff-geo-fixtures-"));
    try {
      const renderAndInspect = async (cssText, htmlBody, viewport = 1440) => {
        const dir = fs.mkdtempSync(path.join(tmp, "case-"));
        fs.writeFileSync(
          path.join(dir, "index.html"),
          `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${cssText}</style></head><body>${htmlBody}</body></html>`,
        );
        return withBrowserSession(dir, async ({ browser, baseUrl }) => {
          const context = await browser.newContext({ viewport: { width: viewport, height: 900 } });
          await context.addInitScript(trackBrowserSignalsInit);
          const page = await context.newPage();
          await page.goto(baseUrl, { waitUntil: "networkidle" });
          const snapshot = await page.evaluate(measureDomSnapshot);
          await context.close();
          return inspectVisualGeometry({
            serveDir: dir,
            route: "/",
            viewport,
            thresholds,
            snapshot,
            evidenceFile: "snapshot.json",
            evidenceHash: "hash",
            conditions: { viewport },
          });
        });
      };

      // POSITIVE: root wrapper 0px, flat unboxed text 0px, <hr>, <svg>, joined-group inner 0px, var(--r) 8px, responsive >=4px
      const posCss = `
        :root { --r: 8px; }
        html, body, .root-wrap { margin: 0; padding: 0; border-radius: 0px; background: #fff; color: #111; }
        .flat-copy { padding: 12px; border-radius: 0px; background: #fff; }
        hr { border-radius: 0px; }
        .card { background: #f3f4f6; border: 1px solid #d1d5db; border-radius: var(--r); padding: 16px; width: 280px; }
        .joined { display: inline-flex; border-radius: 8px; overflow: hidden; border: 1px solid #ccc; background: #fff; }
        .joined button { border-radius: 0px; border: 0; padding: 8px 14px; background: #eee; color: #111; }
        @media (max-width: 768px) { .card { border-radius: 6px; } }
      `;
      const posBody = `
        <div class="root-wrap">
          <div class="flat-copy"><p>Unboxed copy region</p></div>
          <hr>
          <svg aria-label="Rule" width="24" height="24"><rect x="0" y="0" width="24" height="24" rx="0"/></svg>
          <div class="card" data-surface="true">Rounded Card</div>
          <div class="joined" data-ff-joined-group="true">
            <button type="button" data-ff-joined-item="true">Day</button>
            <button type="button" data-ff-joined-item="true">Week</button>
          </div>
        </div>
      `;
      const posDesktop = await renderAndInspect(posCss, posBody, 1440);
      assert.equal(posDesktop.status, "PASS", JSON.stringify(posDesktop.observed));
      const posMobile = await renderAndInspect(posCss, posBody, 390);
      assert.equal(posMobile.status, "PASS", JSON.stringify(posMobile.observed));

      // NEGATIVE 1: Sharp 0px card
      const negZero = await renderAndInspect(
        `.card { background: #eee; border: 1px solid #333; border-radius: 0px; width: 200px; height: 80px; }`,
        `<div class="card" data-surface="true">Sharp card</div>`,
      );
      assert.equal(negZero.status, "FAIL");
      assert.equal(negZero.ruleId, "UI-002");

      // NEGATIVE 2: Sub-threshold 2px button
      const neg2px = await renderAndInspect(
        `button { background: #111; color: #fff; border: 1px solid #111; border-radius: 2px; padding: 10px 16px; }`,
        `<button type="button">Tight</button>`,
      );
      assert.equal(neg2px.status, "FAIL");
      assert.equal(neg2px.observed.failingSurfaces[0].minRadiusPx, 2);

      // NEGATIVE 3: CSS variable resolves to 0px
      const negVar = await renderAndInspect(
        `:root { --btn-r: 0px; } button { background: #111; color: #fff; border-radius: var(--btn-r); padding: 10px 16px; }`,
        `<button type="button">Var Sharp</button>`,
      );
      assert.equal(negVar.status, "FAIL");
      assert.equal(negVar.observed.failingSurfaces[0].minRadiusPx, 0);

      // NEGATIVE 4: Responsive @media override drops radius to 0px on mobile while passing on desktop
      const negMediaCss = `.card { background: #eee; border: 1px solid #333; border-radius: 10px; width: 220px; padding: 12px; } @media (max-width: 768px) { .card { border-radius: 0px; } }`;
      const negMediaBody = `<div class="card" data-surface="true">Responsive card</div>`;
      assert.equal((await renderAndInspect(negMediaCss, negMediaBody, 1440)).status, "PASS");
      assert.equal((await renderAndInspect(negMediaCss, negMediaBody, 390)).status, "FAIL");
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
