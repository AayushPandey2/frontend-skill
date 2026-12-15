import fs from "node:fs";
import path from "node:path";
import { badArgs } from "../core/errors.mjs";
import { lintCopyContextually } from "./static/copy.mjs";
import { detectDesignAntiPatterns } from "../originality/anti-patterns.mjs";
import { analyzeDensity } from "../perception/density.mjs";
import { analyzeAlignment } from "../perception/alignment.mjs";
import { analyzeWhitespace } from "../perception/whitespace.mjs";
import { analyzeVisualWeight } from "../perception/weight.mjs";
import { analyzeAttentionHeuristic } from "../perception/attention.mjs";
import { analyzeHierarchy } from "../perception/hierarchy.mjs";
import { analyzeVisualNoise } from "../perception/noise.mjs";

const SCAN_EXTS = new Set([".css", ".html", ".htm", ".js", ".mjs", ".jsx", ".tsx", ".vue", ".svelte", ".astro"]);
const IGNORE_DIRS = new Set(["node_modules", ".git", ".formforge", "dist"]);

function collectTargets(targetAbs) {
  if (!fs.existsSync(targetAbs)) {
    throw badArgs(`Target path does not exist: ${targetAbs}`);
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

export function critiqueTarget({ projectRoot, targetPath = null } = {}) {
  if (!projectRoot && !targetPath) {
    throw badArgs("critique requires --project PATH or --target PATH");
  }
  const baseRoot = path.resolve(projectRoot || path.dirname(targetPath));
  const scanTarget = path.resolve(targetPath || projectRoot);
  const files = collectTargets(scanTarget);

  const issues = [];
  const colors = new Set();
  const fonts = new Set();
  const headings = [];
  let combinedText = "";
  let badgeCount = 0;

  for (const full of files) {
    const rel = path.relative(baseRoot, full).split(path.sep).join("/");
    const text = fs.readFileSync(full, "utf8");
    combinedText += `\n${text}`;

    for (const m of text.matchAll(/#(?:[0-9a-fA-F]{3,8})\b/g)) colors.add(m[0].toLowerCase());
    for (const m of text.matchAll(/font-family\s*:\s*([^;{}\n]+)/gi)) fonts.add(m[1].trim());
    for (const m of text.matchAll(/<h[1-6][^>]*>([^<]+)<\/h[1-6]>/gi)) headings.push(m[1].trim());
    badgeCount += (text.match(/\bff-badge\b|\bbadge\b/gi) || []).length;

    if (text.includes("ff-log")) {
      issues.push({ file: rel, ruleId: "REF-002", severity: "error", message: "Contains synthetic #ff-log harness glue" });
    }
    if (/--ff-error\b/.test(text) && !/--ff-danger\b/.test(text)) {
      issues.push({ file: rel, ruleId: "TOK-001", severity: "warning", message: "Uses deprecated --ff-error without standardized --ff-danger" });
    }
    if (/outline\s*:\s*(?:none|0)\b/i.test(text) && !text.includes("focus-visible")) {
      issues.push({ file: rel, ruleId: "A11Y-001", severity: "error", message: "Suppresses focus outline without :focus-visible replacement" });
    }
    if ((/@keyframes\b|transition\s*:|animation\s*:/i.test(text)) && full.endsWith(".css") && !text.includes("prefers-reduced-motion")) {
      issues.push({ file: rel, ruleId: "MOT-002", severity: "warning", message: "CSS motion declarations lack @media (prefers-reduced-motion: reduce)" });
    }
  }

  const copyIssues = lintCopyContextually({ bodyText: combinedText, headings, controls: [] });
  for (const ci of copyIssues) {
    issues.push({ file: path.relative(baseRoot, scanTarget) || ".", ruleId: "CPY-001", severity: "error", message: `Copy defect (${ci.type}): ${ci.match || ""}` });
  }

  const anti = detectDesignAntiPatterns({ snapshot: { bodyText: combinedText, controls: [] }, cssText: combinedText });
  for (const hit of anti.hits || []) {
    issues.push({
      file: path.relative(baseRoot, scanTarget) || ".",
      ruleId: "ORI-001",
      severity: hit.severity === "blocker" ? "error" : "warning",
      message: `Anti-pattern detected: ${hit.id}`,
    });
  }

  const proxyBoxes = [
    { x: 40, y: 40, width: 520, height: 180, isHeading: true },
    { x: 40, y: 240, width: 220, height: 48, accent: true },
    { x: 640, y: 40, width: 420, height: 240 },
  ];
  const viewport = { width: 1440, height: 900 };
  const perception = {
    density: analyzeDensity(proxyBoxes, viewport),
    alignment: analyzeAlignment(proxyBoxes),
    whitespace: analyzeWhitespace(proxyBoxes, viewport),
    visualWeight: analyzeVisualWeight(proxyBoxes, viewport),
    attention: analyzeAttentionHeuristic(proxyBoxes, viewport),
    hierarchy: analyzeHierarchy({ h1Px: 44, h2Px: 26, bodyPx: 16 }),
    visualNoise: analyzeVisualNoise({ distinctColors: colors.size, distinctFonts: Math.max(1, fonts.size), badgeCount }),
  };

  return {
    ok: issues.filter((i) => i.severity === "error").length === 0,
    projectRoot: baseRoot,
    target: scanTarget,
    filesScanned: files.length,
    issues,
    perception,
    summary: {
      errors: issues.filter((i) => i.severity === "error").length,
      warnings: issues.filter((i) => i.severity === "warning").length,
      distinctColors: colors.size,
      distinctFonts: fonts.size,
    },
  };
}
