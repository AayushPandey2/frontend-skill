import fs from "node:fs";
import path from "node:path";
import postcss from "postcss";
import { makeFinding } from "../evidence/report.mjs";

export function inspectVisualColor(ctx) {
  const issues = [];
  const contrastViolations = (ctx.axeViolations || []).filter((v) => v.id === "color-contrast");
  for (const v of contrastViolations) {
    issues.push({ issue: "axe-color-contrast", nodes: v.nodes, description: v.description });
  }

  if (ctx.tokens?.contrastChecks && ctx.tokens.contrastChecks.aaPass === false) {
    issues.push({ issue: "token-contrast-aa-fail", contrastChecks: ctx.tokens.contrastChecks });
  }

  for (const sample of ctx.snapshot?.contrastSamples || []) {
    if (sample.ratio < sample.required) {
      issues.push({
        issue: "computed-dom-contrast-fail",
        selector: sample.selector,
        ratio: sample.ratio,
        required: sample.required,
        fg: sample.fg,
        bg: sample.bg,
      });
    }
  }

  const tokenVarsFound = new Set();
  if (ctx.serveDir && fs.existsSync(ctx.serveDir)) {
    for (const rel of fs.readdirSync(ctx.serveDir, { recursive: true })) {
      if (!String(rel).endsWith(".css")) continue;
      const full = path.join(ctx.serveDir, String(rel));
      if (!fs.statSync(full).isFile()) continue;
      try {
        const root = postcss.parse(fs.readFileSync(full, "utf8"), { from: full });
        root.walkDecls((decl) => {
          if (decl.prop.startsWith("--ff-")) tokenVarsFound.add(decl.prop);
        });
      } catch {
        // Malformed CSS reported by static/source
      }
    }
  }

  if (tokenVarsFound.size === 0 || !tokenVarsFound.has("--ff-bg") || !tokenVarsFound.has("--ff-text")) {
    issues.push({
      issue: "missing-active-color-tokens",
      foundCount: tokenVarsFound.size,
      required: ["--ff-bg", "--ff-text"],
    });
  }

  return makeFinding({
    ruleId: "TOK-001",
    inspectorId: "visual/color",
    status: issues.length === 0 ? "PASS" : "FAIL",
    route: ctx.route,
    viewport: ctx.viewport,
    observed: {
      activeTokenCount: tokenVarsFound.size,
      contrastViolationsCount: contrastViolations.length,
      issues,
    },
    expected: "Active semantic color tokens loaded with zero axe color-contrast violations",
    evidencePointer: ctx.evidenceFile,
    evidenceHash: ctx.evidenceHash,
    reproducibleConditions: ctx.conditions,
    correctionHint: "Restore active design-tokens.css custom properties and ensure AA color contrast",
  });
}
