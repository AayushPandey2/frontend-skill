/**
 * SARIF 2.1.0 Reporter & `--static-only` Verification Scanner for Formforge v6.0.0-alpha.5.
 *
 * - `buildSarifReport({ issues, toolVersion, baseDir })` produces valid SARIF 2.1.0
 *   mapping `BLOCKER|CRITICAL|MAJOR -> error`, `MINOR -> warning`, `INFORMATIONAL -> note`.
 * - For browser-only findings without `sourceLocations`, preserves `route`, `viewport`,
 *   and `target` in `result.properties` and `locations[0].logicalLocations` WITHOUT
 *   fabricating `physicalLocation` file/line numbers.
 * - `runStaticVerification({ projectDir, outDir })` performs read-only `--static-only`
 *   source checks (REF-002 `#ff-log` glue, A11Y-001 missing `alt` / `outline:none`
 *   without `:focus-visible`, MOT-002 `prefers-reduced-motion`, CPY-001 placeholders),
 *   explicitly dropping obsolete v5 `UI-002` `border-radius: 0` rule.
 * - Zero third-party dependencies; Node.js >=18.18.0 pure ESM.
 */
import fs from "node:fs";
import path from "node:path";
import { badArgs } from "../core/errors.mjs";
import { writeJsonAtomic } from "../core/io.mjs";
import { assertNotInSkillRoot, getRuntimePaths, isPathInside, resolveProjectRoot } from "../core/paths.mjs";
import { detectCopyPlaceholders } from "./copy-lint.mjs";

export const SARIF_SCHEMA_URI = "https://json.schemastore.org/sarif-2.1.0.json";
export const SARIF_VERSION = "2.1.0";

const SCAN_EXTS = new Set([
  ".html",
  ".htm",
  ".css",
  ".js",
  ".mjs",
  ".jsx",
  ".tsx",
  ".vue",
  ".svelte",
  ".astro",
]);

const MARKUP_EXTS = new Set([".html", ".htm", ".jsx", ".tsx", ".vue", ".svelte", ".astro"]);
const HTML_ONLY_EXTS = new Set([".html", ".htm"]);
const IGNORE_DIRS = new Set(["node_modules", ".git", ".formforge", "dist", "build", ".next", ".nuxt"]);

export const STATIC_RULE_METADATA = Object.freeze({
  "REF-002": Object.freeze({
    id: "REF-002",
    name: "ZeroHarnessGlue",
    shortDescription: "Components must be self-contained without synthetic #ff-log harness glue.",
    defaultLevel: "error",
    category: "static",
  }),
  "A11Y-001": Object.freeze({
    id: "A11Y-001",
    name: "AccessibleSemanticsAndFocus",
    shortDescription: "Interactive controls, images, and focus styles must preserve accessibility semantics.",
    defaultLevel: "error",
    category: "accessibility",
  }),
  "MOT-002": Object.freeze({
    id: "MOT-002",
    name: "ReducedMotionFallback",
    shortDescription: "CSS animations and transitions must respect prefers-reduced-motion: reduce.",
    defaultLevel: "warning",
    category: "motion",
  }),
  "CPY-001": Object.freeze({
    id: "CPY-001",
    name: "ObjectiveCopyHygiene",
    shortDescription: "Visible UI copy must avoid Lorem ipsum, unresolved template expressions, and placeholder markers.",
    defaultLevel: "error",
    category: "copy",
  }),
});

/**
 * Map Formforge issue severity to canonical SARIF 2.1.0 result level.
 *
 * @param {string} severity
 * @returns {"error" | "warning" | "note"}
 */
export function mapSeverityToSarifLevel(severity) {
  switch (String(severity || "").toUpperCase()) {
    case "BLOCKER":
    case "CRITICAL":
    case "MAJOR":
      return "error";
    case "MINOR":
      return "warning";
    case "INFORMATIONAL":
    default:
      return "note";
  }
}

function normalizeUri(uri, baseDir) {
  if (typeof uri !== "string" || uri.trim().length === 0) return "";
  const trimmed = uri.trim();
  if (/^[a-z]+:\/\//i.test(trimmed)) return trimmed;
  if (baseDir && path.isAbsolute(trimmed)) {
    return path.relative(path.resolve(baseDir), trimmed).split(path.sep).join("/");
  }
  return trimmed.split(path.sep).join("/").replace(/^\.\//, "");
}

function formatRuleName(ruleId) {
  return String(ruleId || "Rule")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join("") || "FormforgeRule";
}

function formatResultMessage(issue) {
  const observed = typeof issue?.observed === "string" ? issue.observed.trim() : "";
  const expected = typeof issue?.expected === "string" ? issue.expected.trim() : "";
  if (observed && expected) {
    return `${observed} (expected: ${expected})`;
  }
  return observed || expected || `Rule ${issue?.ruleId || "unknown"} triggered.`;
}

/**
 * Build a valid SARIF 2.1.0 report from canonical Formforge verification issues.
 *
 * @param {{
 *   issues?: Array<Record<string, any>>,
 *   toolVersion?: string,
 *   toolName?: string,
 *   informationUri?: string,
 *   baseDir?: string | null,
 *   rules?: Array<Record<string, any>>,
 * }} [params]
 * @returns {Record<string, any>}
 */
export function buildSarifReport({
  issues = [],
  toolVersion = "6.0.0-alpha.5",
  toolName = "formforge-verify",
  informationUri = "https://github.com/AayushPandey2/frontend-skill",
  baseDir = null,
  rules = [],
} = {}) {
  const normalizedIssues = Array.isArray(issues) ? issues : [];
  const ruleMap = new Map();

  for (const r of Array.isArray(rules) ? rules : []) {
    if (!r || typeof r !== "object" || typeof r.id !== "string") continue;
    ruleMap.set(r.id, {
      id: r.id,
      name: r.name || formatRuleName(r.id),
      shortDescription: {
        text:
          typeof r.shortDescription === "string"
            ? r.shortDescription
            : r.shortDescription?.text || `Formforge rule ${r.id}`,
      },
      defaultConfiguration: {
        level: r.defaultLevel || r.defaultConfiguration?.level || "error",
      },
      ...(r.category ? { properties: { category: r.category } } : {}),
    });
  }

  const results = [];
  for (const issue of normalizedIssues) {
    if (!issue || typeof issue !== "object" || typeof issue.ruleId !== "string") continue;
    const level = mapSeverityToSarifLevel(issue.severity);

    if (!ruleMap.has(issue.ruleId)) {
      const builtIn = STATIC_RULE_METADATA[issue.ruleId];
      ruleMap.set(issue.ruleId, {
        id: issue.ruleId,
        name: builtIn?.name || formatRuleName(issue.ruleId),
        shortDescription: {
          text: builtIn?.shortDescription || issue.expected || `Formforge verification rule ${issue.ruleId}`,
        },
        defaultConfiguration: {
          level: builtIn?.defaultLevel || level,
        },
        properties: {
          category: builtIn?.category || issue.category || "static",
        },
      });
    }

    const properties = {
      issueId: issue.id || null,
      category: issue.category || null,
      severity: issue.severity || null,
      status: issue.status || "CONFIRMED",
      criticalRequirement: Boolean(issue.criticalRequirement),
      route: issue.route || "/",
      viewport: issue.viewport ?? null,
      target: issue.target ?? null,
    };
    if (typeof issue.recommendedCorrection === "string" && issue.recommendedCorrection.trim()) {
      properties.recommendedCorrection = issue.recommendedCorrection;
    }

    const sourceLocs = Array.isArray(issue.sourceLocations)
      ? issue.sourceLocations.filter((loc) => loc && typeof loc.uri === "string" && loc.uri.trim().length > 0)
      : [];

    let locations;
    if (sourceLocs.length > 0) {
      locations = sourceLocs.map((loc) => {
        const physicalLocation = {
          artifactLocation: {
            uri: normalizeUri(loc.uri, baseDir),
            uriBaseId: "%SRCROOT%",
          },
        };
        if (Number.isInteger(loc.startLine) && loc.startLine >= 1) {
          physicalLocation.region = { startLine: loc.startLine };
          if (Number.isInteger(loc.endLine) && loc.endLine >= loc.startLine) {
            physicalLocation.region.endLine = loc.endLine;
          }
        }
        return { physicalLocation };
      });
    } else {
      // Browser-only finding: preserve route, viewport, and target in logicalLocations
      // and result.properties WITHOUT fabricating physicalLocation file/line numbers.
      const routeLabel = typeof issue.route === "string" && issue.route.trim() ? issue.route.trim() : "/";
      const targetName =
        issue.target?.selector ||
        issue.target?.accessibleName ||
        routeLabel;
      const fqn = issue.target?.selector ? `${routeLabel}#${issue.target.selector}` : routeLabel;

      locations = [
        {
          logicalLocations: [
            {
              name: targetName,
              fullyQualifiedName: fqn,
              kind: issue.target?.selector ? "element" : "route",
              properties: {
                route: routeLabel,
                viewport: issue.viewport ?? null,
                target: issue.target ?? null,
              },
            },
          ],
        },
      ];
    }

    results.push({
      ruleId: issue.ruleId,
      level,
      message: { text: formatResultMessage(issue) },
      locations,
      properties,
    });
  }

  return {
    $schema: SARIF_SCHEMA_URI,
    version: SARIF_VERSION,
    runs: [
      {
        tool: {
          driver: {
            name: toolName,
            version: toolVersion,
            informationUri,
            rules: [...ruleMap.values()],
          },
        },
        results,
      },
    ],
  };
}

function collectSourceFiles(targetAbs) {
  if (!fs.existsSync(targetAbs)) {
    throw badArgs(`Static verification target does not exist: ${targetAbs}`, { target: targetAbs });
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
      if (fst.isDirectory()) {
        walk(full);
      } else if (SCAN_EXTS.has(path.extname(entry).toLowerCase())) {
        files.push(full);
      }
    }
  }
  walk(targetAbs);
  return files.sort();
}

function lineNumberAt(text, index) {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

/**
 * Mask non-visible markup (`<script>`, `<style>`, `<code>`, `<pre>`, `<kbd>`, `<samp>`,
 * HTML comments, and tag markup) with spaces while preserving `\n` so line numbers remain exact.
 *
 * @param {string} html
 * @returns {string}
 */
function maskNonVisibleHtmlPreservingLines(html) {
  const maskMatch = (m) => m.replace(/[^\n]/g, " ");
  return html
    .replace(/<!--[\s\S]*?-->/g, maskMatch)
    .replace(/<(script|style|noscript|template|pre|code|kbd|samp)\b[^>]*>[\s\S]*?<\/\1>/gi, maskMatch)
    .replace(/<[^>]+>/g, maskMatch);
}

function makeStaticIssue({
  index,
  ruleId,
  category,
  severity,
  file,
  line,
  expected,
  observed,
  recommendedCorrection,
}) {
  return {
    id: `static-${String(index).padStart(3, "0")}`,
    ruleId,
    category,
    severity,
    status: "CONFIRMED",
    route: "/",
    viewport: null,
    target: { role: "source-file", accessibleName: file, selector: `${file}:${line}`, tagName: null },
    expected,
    observed,
    reproduction: [`Inspect ${file} at line ${line}`],
    evidence: [{ file, line }],
    sourceLocations: [{ uri: file, startLine: line, endLine: line, resolved: true }],
    criticalRequirement: severity === "CRITICAL" || severity === "BLOCKER",
    recommendedCorrection,
  };
}

/**
 * Run `--static-only` source verification without launching a browser or mutating source files.
 *
 * @param {{
 *   projectDir: string,
 *   outDir?: string | null,
 *   sarif?: boolean,
 *   toolVersion?: string,
 * }} params
 */
export function runStaticVerification({
  projectDir,
  outDir = null,
  sarif = true,
  toolVersion = "6.0.0-alpha.5",
} = {}) {
  if (!projectDir || typeof projectDir !== "string" || projectDir.trim().length === 0) {
    throw badArgs("runStaticVerification requires a non-empty projectDir");
  }

  const absProjectDir = resolveProjectRoot(projectDir);
  const files = collectSourceFiles(absProjectDir);
  const issues = [];
  let issueIndex = 1;

  for (const full of files) {
    const rel = path.relative(absProjectDir, full).split(path.sep).join("/");
    const text = fs.readFileSync(full, "utf8");
    const ext = path.extname(full).toLowerCase();

    // 1. REF-002: Broken synthetic #ff-log harness glue
    for (const m of text.matchAll(/#ff-log\b|getElementById\(\s*['"]ff-log['"]\s*\)|\bid\s*=\s*['"]ff-log['"]/gi)) {
      const line = lineNumberAt(text, m.index ?? 0);
      issues.push(
        makeStaticIssue({
          index: issueIndex++,
          ruleId: "REF-002",
          category: "static",
          severity: "CRITICAL",
          file: rel,
          line,
          expected: "Self-contained component state without synthetic #ff-log harness glue",
          observed: `Synthetic #ff-log harness glue detected in ${rel}:${line}`,
          recommendedCorrection: "Replace #ff-log glue with component-owned DOM/ARIA state or CustomEvent.",
        }),
      );
    }

    // 2. A11Y-001: <img> missing alt attribute
    if (MARKUP_EXTS.has(ext)) {
      for (const m of text.matchAll(/<img\b(?![^>]*\balt\s*=)[^>]*>/gi)) {
        const line = lineNumberAt(text, m.index ?? 0);
        issues.push(
          makeStaticIssue({
            index: issueIndex++,
            ruleId: "A11Y-001",
            category: "accessibility",
            severity: "MAJOR",
            file: rel,
            line,
            expected: "All <img> elements declare an alt attribute (empty alt=\"\" only for decorative images)",
            observed: `<img> missing alt attribute in ${rel}:${line}`,
            recommendedCorrection: "Add descriptive alt text or alt=\"\" if the image is purely decorative.",
          }),
        );
      }
    }

    // 3. A11Y-001: outline: none / 0 without :focus-visible
    if ((ext === ".css" || text.includes("<style") || /outline\s*:\s*(?:none|0)\b/i.test(text)) && !text.includes("focus-visible")) {
      for (const m of text.matchAll(/outline\s*:\s*(?:none|0)\b/gi)) {
        const line = lineNumberAt(text, m.index ?? 0);
        issues.push(
          makeStaticIssue({
            index: issueIndex++,
            ruleId: "A11Y-001",
            category: "accessibility",
            severity: "MAJOR",
            file: rel,
            line,
            expected: "Focus outlines remain visible or provide an explicit :focus-visible replacement",
            observed: `Focus outline removed without :focus-visible replacement in ${rel}:${line}`,
            recommendedCorrection: "Preserve native focus outline or pair with an explicit :focus-visible indicator.",
          }),
        );
      }
    }

    // 4. MOT-002: CSS animations/transitions without prefers-reduced-motion
    // (Note: obsolete v5 UI-002 border-radius: 0 rule is intentionally dropped.)
    if (ext === ".css" || text.includes("<style")) {
      const motionMatch = text.match(/@keyframes\b|transition\s*:|animation\s*:/i);
      if (motionMatch && !text.includes("prefers-reduced-motion")) {
        const line = lineNumberAt(text, motionMatch.index ?? 0);
        issues.push(
          makeStaticIssue({
            index: issueIndex++,
            ruleId: "MOT-002",
            category: "motion",
            severity: "MINOR",
            file: rel,
            line,
            expected: "CSS animations and transitions include @media (prefers-reduced-motion: reduce) fallback",
            observed: `Motion declarations lack prefers-reduced-motion fallback in ${rel}:${line}`,
            recommendedCorrection: "Add a @media (prefers-reduced-motion: reduce) rule disabling or reducing motion.",
          }),
        );
      }
    }

    // 5. CPY-001: Objective placeholder checks (never bans subjective English marketing phrases)
    if (HTML_ONLY_EXTS.has(ext)) {
      const masked = maskNonVisibleHtmlPreservingLines(text);
      const hits = detectCopyPlaceholders(masked, { allowTemplateSyntax: false });
      for (const hit of hits) {
        const line = lineNumberAt(masked, hit.index);
        issues.push(
          makeStaticIssue({
            index: issueIndex++,
            ruleId: "CPY-001",
            category: "copy",
            severity: "MAJOR",
            file: rel,
            line,
            expected: "Visible markup contains grounded copy without Lorem ipsum or unresolved placeholders",
            observed: `Copy placeholder (${hit.kind}: "${hit.match}") detected in ${rel}:${line}`,
            recommendedCorrection: `Replace "${hit.match}" with grounded UI copy.`,
          }),
        );
      }
    } else {
      // For JS/TS/JSX/TSX/Vue/Svelte/Astro/CSS, allow framework template expressions (`${...}` / `{{...}}`)
      // and strip single-line/block comments so code comments with TODO: don't trigger copy lint.
      const commentMasked = text
        .replace(/\/\/[^\n]*/g, (m) => m.replace(/[^\n]/g, " "))
        .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
      const hits = detectCopyPlaceholders(commentMasked, { allowTemplateSyntax: true });
      for (const hit of hits) {
        const line = lineNumberAt(commentMasked, hit.index);
        issues.push(
          makeStaticIssue({
            index: issueIndex++,
            ruleId: "CPY-001",
            category: "copy",
            severity: "MAJOR",
            file: rel,
            line,
            expected: "Source contains no Lorem ipsum or bracket placeholder markers",
            observed: `Copy placeholder (${hit.kind}: "${hit.match}") detected in ${rel}:${line}`,
            recommendedCorrection: `Replace "${hit.match}" with grounded UI copy.`,
          }),
        );
      }
    }
  }

  const errorCount = issues.filter((i) => mapSeverityToSarifLevel(i.severity) === "error").length;
  const warningCount = issues.filter((i) => mapSeverityToSarifLevel(i.severity) === "warning").length;
  const noteCount = issues.filter((i) => mapSeverityToSarifLevel(i.severity) === "note").length;

  const sarifReport = sarif
    ? buildSarifReport({
        issues,
        toolVersion,
        baseDir: absProjectDir,
      })
    : null;

  let sarifPath = null;
  if (sarifReport && outDir) {
    const resolvedOutDir = path.resolve(outDir);
    assertNotInSkillRoot(resolvedOutDir);
    const runtimePaths = getRuntimePaths(absProjectDir);
    if (isPathInside(absProjectDir, resolvedOutDir) && !isPathInside(runtimePaths.root, resolvedOutDir)) {
      throw badArgs(
        `Runtime SARIF output inside project must reside under .formforge/ (received: ${outDir})`,
        { outDir, expectedRoot: runtimePaths.root },
      );
    }
    const targetFile = path.join(resolvedOutDir, "verify-report.sarif.json");
    const written = writeJsonAtomic(
      targetFile,
      sarifReport,
      isPathInside(absProjectDir, resolvedOutDir) ? { projectDir: absProjectDir } : {},
    );
    sarifPath = written.path;
  }

  return {
    ok: errorCount === 0,
    exitCode: errorCount > 0 ? 1 : 0,
    projectDir: absProjectDir,
    filesScanned: files.length,
    errorCount,
    warningCount,
    noteCount,
    issues,
    sarifReport,
    sarifPath,
  };
}
