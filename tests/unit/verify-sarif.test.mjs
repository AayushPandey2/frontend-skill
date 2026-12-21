import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";

import { loadSchema, validateWithSchema } from "../../skills/formforge/scripts/lib/core/schema.mjs";
import {
  SARIF_SCHEMA_URI,
  SARIF_VERSION,
  buildSarifReport,
  mapSeverityToSarifLevel,
  runStaticVerification,
} from "../../skills/formforge/scripts/lib/verify/sarif.mjs";

const issueSchema = loadSchema("issue");

function assertIssuesValid(issues) {
  for (const issue of issues) {
    const res = validateWithSchema(issueSchema, issue);
    assert.equal(res.valid, true, `Issue ${issue.id} failed schema validation: ${JSON.stringify(res.errors)}`);
  }
}

test("sarif: severity mapping follows BLOCKER/CRITICAL/MAJOR -> error, MINOR -> warning, INFORMATIONAL -> note", () => {
  assert.equal(mapSeverityToSarifLevel("BLOCKER"), "error");
  assert.equal(mapSeverityToSarifLevel("CRITICAL"), "error");
  assert.equal(mapSeverityToSarifLevel("MAJOR"), "error");
  assert.equal(mapSeverityToSarifLevel("MINOR"), "warning");
  assert.equal(mapSeverityToSarifLevel("INFORMATIONAL"), "note");
});

test("sarif: buildSarifReport emits valid SARIF 2.1.0 and never fabricates physicalLocation for browser-only findings", () => {
  const issues = [
    {
      id: "issue-001",
      ruleId: "FUNCTIONAL_EXPECTED_STATE_MISSING",
      category: "functional",
      severity: "MAJOR",
      status: "CONFIRMED",
      route: "/checkout",
      viewport: { width: 390, height: 844, deviceScaleFactor: 1 },
      target: { role: "button", accessibleName: "Apply", selector: "#apply-btn", tagName: "button" },
      expected: "Discount summary updates",
      observed: "No semantic transition observed within 2500ms",
      reproduction: ["Navigate to /checkout", "Click #apply-btn"],
      evidence: [".formforge/evidence/apply.png"],
      sourceLocations: [],
      criticalRequirement: true,
      recommendedCorrection: "Wire #apply-btn click handler to coupon state",
    },
    {
      id: "issue-002",
      ruleId: "REVIEW_SIGNAL_SIMILARITY",
      category: "ruv",
      severity: "MINOR",
      status: "REVIEW_SIGNAL",
      route: "/",
      viewport: null,
      target: null,
      expected: "Review palette similarity",
      observed: "Palette matches reference within Delta-E_OK < 0.03",
      sourceLocations: [],
      criticalRequirement: false,
    },
    {
      id: "issue-003",
      ruleId: "REF-002",
      category: "static",
      severity: "CRITICAL",
      status: "CONFIRMED",
      route: "/",
      viewport: null,
      target: null,
      expected: "No #ff-log glue",
      observed: "Detected #ff-log in src/app.js:12",
      sourceLocations: [{ uri: "src/app.js", startLine: 12, endLine: 12, resolved: true }],
      criticalRequirement: true,
    },
    {
      id: "issue-004",
      ruleId: "FONT_INFO",
      category: "fonts",
      severity: "INFORMATIONAL",
      status: "CONFIRMED",
      route: "/",
      viewport: null,
      target: null,
      expected: "System font stack intentional",
      observed: "Intentional system-ui typography verified",
      sourceLocations: [],
      criticalRequirement: false,
    },
  ];

  const sarif = buildSarifReport({ issues, toolVersion: "6.0.0-alpha.5" });
  assert.equal(sarif.$schema, SARIF_SCHEMA_URI);
  assert.equal(sarif.version, SARIF_VERSION);
  assert.equal(sarif.runs.length, 1);

  const run = sarif.runs[0];
  assert.equal(run.tool.driver.version, "6.0.0-alpha.5");
  assert.equal(run.tool.driver.rules.length, 4);
  assert.equal(run.results.length, 4);

  // Browser-only finding: NO physicalLocation, preserves route/viewport/target in properties and logicalLocations
  const browserResult = run.results[0];
  assert.equal(browserResult.level, "error");
  assert.equal(browserResult.locations[0].physicalLocation, undefined);
  assert.equal(browserResult.locations[0].logicalLocations[0].properties.route, "/checkout");
  assert.deepEqual(browserResult.locations[0].logicalLocations[0].properties.viewport, {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
  });
  assert.equal(browserResult.properties.target.selector, "#apply-btn");

  // MINOR -> warning, INFORMATIONAL -> note
  assert.equal(run.results[1].level, "warning");
  assert.equal(run.results[3].level, "note");

  // Static finding with sourceLocations -> physicalLocation present
  const staticResult = run.results[2];
  assert.equal(staticResult.level, "error");
  assert.equal(staticResult.locations[0].physicalLocation.artifactLocation.uri, "src/app.js");
  assert.equal(staticResult.locations[0].physicalLocation.region.startLine, 12);
});

test("sarif: runStaticVerification catches REF-002, A11Y-001, MOT-002, CPY-001, drops UI-002, and is strictly read-only on sources", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-sarif-test-"));
  try {
    const htmlPath = path.join(tmpDir, "index.html");
    const cssPath = path.join(tmpDir, "styles.css");
    const jsPath = path.join(tmpDir, "app.js");

    const htmlSrc = [
      "<!doctype html>",
      "<html>",
      "<body>",
      '  <img src="hero.png">',
      "  <p>Lorem ipsum placeholder headline</p>",
      "  <pre><code>{{template_in_code}}</code></pre>",
      "</body>",
      "</html>",
    ].join("\n");

    const cssSrc = [
      ".btn, .card { border-radius: 0px; }",
      ".btn:focus { outline: none; }",
      "@keyframes fade { from { opacity: 0; } to { opacity: 1; } }",
    ].join("\n");

    const jsSrc = [
      'const el = document.getElementById("ff-log");',
      "export function init() { return el; }",
    ].join("\n");

    fs.writeFileSync(htmlPath, htmlSrc, "utf8");
    fs.writeFileSync(cssPath, cssSrc, "utf8");
    fs.writeFileSync(jsPath, jsSrc, "utf8");

    const outDir = path.join(tmpDir, ".formforge", "evidence");
    const res = runStaticVerification({ projectDir: tmpDir, outDir, sarif: true });

    assert.equal(res.ok, false);
    assert.equal(res.exitCode, 1);
    assert.equal(res.filesScanned, 3);
    assertIssuesValid(res.issues);

    const ruleIds = new Set(res.issues.map((i) => i.ruleId));
    assert.ok(ruleIds.has("REF-002"), "Expected REF-002 for #ff-log");
    assert.ok(ruleIds.has("A11Y-001"), "Expected A11Y-001 for missing alt and outline:none");
    assert.ok(ruleIds.has("MOT-002"), "Expected MOT-002 for missing prefers-reduced-motion");
    assert.ok(ruleIds.has("CPY-001"), "Expected CPY-001 for Lorem ipsum");
    assert.equal(ruleIds.has("UI-002"), false, "Obsolete v5 UI-002 border-radius: 0 rule MUST be dropped");

    // Verify SARIF written only inside .formforge/evidence and source files remain untouched
    assert.ok(res.sarifPath && fs.existsSync(res.sarifPath));
    assert.equal(fs.readFileSync(htmlPath, "utf8"), htmlSrc);
    assert.equal(fs.readFileSync(cssPath, "utf8"), cssSrc);
    assert.equal(fs.readFileSync(jsPath, "utf8"), jsSrc);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("sarif: runStaticVerification rejects writing SARIF into project source dir outside .formforge/", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-sarif-guard-"));
  try {
    fs.writeFileSync(path.join(tmpDir, "index.html"), "<main><h1>Hello</h1></main>", "utf8");
    assert.throws(() => {
      runStaticVerification({ projectDir: tmpDir, outDir: path.join(tmpDir, "src"), sarif: true });
    }, /must reside under \.formforge/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
