import fs from "node:fs";
import path from "node:path";
import { badArgs } from "../core/errors.mjs";
import { writeJsonAtomic } from "../core/io.mjs";

const SCAN_EXTS = new Set([".html", ".htm", ".css", ".js", ".mjs", ".jsx", ".tsx", ".vue", ".svelte", ".astro"]);
const IGNORE_DIRS = new Set(["node_modules", ".git", ".formforge", "dist"]);

const RULE_DESCRIPTIONS = {
  "UI-002": { name: "ApplicableRoundedRadius", shortDescription: "Applicable surfaced controls and cards must maintain >=4px corner radius." },
  "A11Y-001": { name: "AccessibleSemanticsAndFocus", shortDescription: "Interactive controls, images, and focus styles must preserve accessibility semantics." },
  "MOT-002": { name: "ReducedMotionFallback", shortDescription: "CSS animations/transitions must respect prefers-reduced-motion: reduce." },
  "CPY-001": { name: "GroundedCopy", shortDescription: "Visible UI copy must avoid placeholder or ungrounded hype slop." },
  "TOK-001": { name: "StandardizedDangerToken", shortDescription: "Use standardized --ff-danger tokens with WCAG AA contrast." },
  "REF-002": { name: "ZeroHarnessGlue", shortDescription: "Components must be self-contained without synthetic #ff-log harness glue." },
};

function collectFiles(targetAbs) {
  if (!fs.existsSync(targetAbs)) {
    throw badArgs(`Detect target does not exist: ${targetAbs}`);
  }
  const st = fs.statSync(targetAbs);
  if (st.isFile()) return [targetAbs];
  const files = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir)) {
      if (IGNORE_DIRS.has(entry)) continue;
      const full = path.join(dir, entry);
      const fst = fs.lstatSync(full);
      if (fst.isSymbolicLink()) continue;
      if (fst.isDirectory()) walk(full);
      else if (SCAN_EXTS.has(path.extname(entry).toLowerCase())) files.push(full);
    }
  }
  walk(targetAbs);
  return files.sort();
}

function lineNumberAt(text, index) {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i++) {
    if (text.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

export function runStaticDetect({ targetPath, sarif = false, outPath = null } = {}) {
  if (!targetPath) throw badArgs("detect requires --target PATH (or --project PATH)");
  const absTarget = path.resolve(targetPath);
  const baseDir = fs.statSync(absTarget).isFile() ? path.dirname(absTarget) : absTarget;
  const files = collectFiles(absTarget);
  const findings = [];

  for (const full of files) {
    const rel = path.relative(baseDir, full).split(path.sep).join("/");
    const text = fs.readFileSync(full, "utf8");
    const ext = path.extname(full).toLowerCase();

    // 1. REF-002: Synthetic #ff-log harness glue
    for (const m of text.matchAll(/#ff-log\b|getElementById\(\s*['"]ff-log['"]\s*\)/g)) {
      findings.push({
        ruleId: "REF-002",
        level: "error",
        message: "Synthetic #ff-log harness dependency detected; replace with component-owned DOM/ARIA state or CustomEvent.",
        file: rel,
        line: lineNumberAt(text, m.index),
      });
    }

    // 2. A11Y-001: outline:none without :focus-visible, or <img> missing alt
    if (!text.includes("focus-visible")) {
      for (const m of text.matchAll(/outline\s*:\s*(?:none|0)\b/gi)) {
        findings.push({
          ruleId: "A11Y-001",
          level: "error",
          message: "Focus outline removed without a visible :focus-visible replacement.",
          file: rel,
          line: lineNumberAt(text, m.index),
        });
      }
    }
    if ([".html", ".htm", ".jsx", ".tsx", ".vue", ".svelte", ".astro"].includes(ext)) {
      for (const m of text.matchAll(/<img\b(?![^>]*\balt=)[^>]*>/gi)) {
        findings.push({
          ruleId: "A11Y-001",
          level: "error",
          message: "<img> element is missing an alt attribute.",
          file: rel,
          line: lineNumberAt(text, m.index),
        });
      }
    }

    // 3. UI-002: Sharp border-radius: 0 on control/card rules
    if (ext === ".css" || text.includes("<style")) {
      for (const m of text.matchAll(/(?:button|\.btn|\.card|input|select|textarea|\[role=['"]button['"]\])[^{]*\{[^}]*border-radius\s*:\s*0(?:px)?\s*(?:;|})/gi)) {
        findings.push({
          ruleId: "UI-002",
          level: "error",
          message: "Applicable control or card declares border-radius: 0 (minimum >=4px required).",
          file: rel,
          line: lineNumberAt(text, m.index),
        });
      }
      if ((/@keyframes\b|transition\s*:|animation\s*:/i.test(text)) && !text.includes("prefers-reduced-motion")) {
        const m = text.match(/@keyframes\b|transition\s*:|animation\s*:/i);
        findings.push({
          ruleId: "MOT-002",
          level: "warning",
          message: "Motion declarations lack @media (prefers-reduced-motion: reduce) fallback.",
          file: rel,
          line: lineNumberAt(text, m.index),
        });
      }
    }

    // 4. CPY-001: Placeholder or ungrounded hype copy
    for (const m of text.matchAll(/\blorem ipsum\b|insert (?:copy|title) here|unlock your potential|revolutionize your workflow/gi)) {
      findings.push({
        ruleId: "CPY-001",
        level: "error",
        message: `Placeholder or ungrounded hype copy detected: "${m[0]}".`,
        file: rel,
        line: lineNumberAt(text, m.index),
      });
    }

    // 5. TOK-001: Deprecated --ff-error without --ff-danger or low-contrast armed color
    if (/--ff-error\b/.test(text) && !/--ff-danger\b/.test(text)) {
      const m = text.match(/--ff-error\b/);
      findings.push({
        ruleId: "TOK-001",
        level: "warning",
        message: "Deprecated --ff-error token used without standardized --ff-danger.",
        file: rel,
        line: lineNumberAt(text, m.index),
      });
    }
  }

  const errorCount = findings.filter((f) => f.level === "error").length;
  const warningCount = findings.filter((f) => f.level === "warning").length;

  const sarifDocument = {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: "formforge-detect",
            version: "5.0.0",
            informationUri: "https://github.com/aayushpandey2/frontend-skill",
            rules: Object.entries(RULE_DESCRIPTIONS).map(([id, info]) => ({
              id,
              name: info.name,
              shortDescription: { text: info.shortDescription },
            })),
          },
        },
        results: findings.map((f) => ({
          ruleId: f.ruleId,
          level: f.level,
          message: { text: f.message },
          locations: [
            {
              physicalLocation: {
                artifactLocation: { uri: f.file },
                region: { startLine: f.line },
              },
            },
          ],
        })),
      },
    ],
  };

  if (outPath) {
    writeJsonAtomic(path.resolve(outPath), sarif ? sarifDocument : { ok: errorCount === 0, filesScanned: files.length, errorCount, warningCount, findings });
  }

  return {
    ok: errorCount === 0,
    exitCode: errorCount > 0 ? 1 : 0,
    target: absTarget,
    filesScanned: files.length,
    errorCount,
    warningCount,
    findings,
    sarifDocument: sarif ? sarifDocument : undefined,
  };
}
