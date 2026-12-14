import fs from "node:fs";
import path from "node:path";
import postcss from "postcss";
import { makeFinding } from "../evidence/report.mjs";

export function inspectStaticSource(ctx) {
  const distDir = ctx.serveDir;
  const issues = [];
  if (!distDir || !fs.existsSync(distDir)) {
    return makeFinding({
      ruleId: "CMP-001",
      inspectorId: "static/source",
      status: "FAIL",
      route: ctx.route,
      viewport: ctx.viewport,
      observed: { reason: "Missing compiled output directory" },
      expected: "Valid parsed HTML/CSS/JS output",
      evidencePointer: ctx.evidenceFile,
      evidenceHash: ctx.evidenceHash,
      correctionHint: "Run formforge compile before audit",
    });
  }

  for (const entry of fs.readdirSync(distDir, { recursive: true })) {
    const full = path.join(distDir, entry);
    if (!fs.statSync(full).isFile()) continue;
    const text = fs.readFileSync(full, "utf8");
    if (entry.endsWith(".css")) {
      try {
        postcss.parse(text, { from: full });
      } catch (e) {
        issues.push({ file: entry, error: `CSS parse error: ${e.message}` });
      }
    }
    if (entry.endsWith(".html") && /\bTODO\b|placeholder="lorem/i.test(text)) {
      issues.push({ file: entry, error: "Unresolved placeholder markup in HTML" });
    }
  }

  return makeFinding({
    ruleId: "CMP-001",
    inspectorId: "static/source",
    status: issues.length === 0 ? "PASS" : "FAIL",
    route: ctx.route,
    viewport: ctx.viewport,
    observed: { issues },
    expected: "Zero CSS parse errors or unresolved placeholder source markers",
    evidencePointer: ctx.evidenceFile,
    evidenceHash: ctx.evidenceHash,
    reproducibleConditions: ctx.conditions,
    correctionHint: "Fix malformed CSS or placeholder markup",
  });
}
