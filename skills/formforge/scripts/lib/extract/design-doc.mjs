/**
 * Formforge v6.0.0-alpha.2 Design Extraction and Existing-Project Intelligence Engine.
 *
 * - Zero third-party runtime dependencies (Node.js >=18.18.0 built-ins + lib/core/* only).
 * - Strictly read-only static analysis: NEVER executes arbitrary project JS/TS/config files.
 * - Never fabricates design properties or line numbers.
 * - Protects existing user-authored DESIGN.md and explicit --out targets unless overwrite: true.
 */
import fs from "node:fs";
import path from "node:path";
import { ArgParseError, parseArgs } from "../core/args.mjs";
import {
  EXIT_CODES,
  buildEnvelope,
  buildErrorEnvelope,
  createTimer,
} from "../core/contract.mjs";
import { FormforgeError, badArgs } from "../core/errors.mjs";
import { writeAtomic, writeJsonAtomic } from "../core/io.mjs";
import {
  assertWritableProjectPath,
  getRuntimePaths,
  resolveProjectRoot,
} from "../core/paths.mjs";

export const DEFAULT_SCAN_LIMITS = Object.freeze({
  maxFiles: 500,
  maxDepth: 8,
  maxBytesPerFile: 262144,
  maxTotalBytes: 8388608,
  maxComponents: 100,
});

export const PROVENANCE_STATUS = Object.freeze({
  OBSERVED: "OBSERVED",
  INFERRED: "INFERRED",
  UNRESOLVED: "UNRESOLVED",
  CONFLICTING: "CONFLICTING",
  NOT_FOUND: "NOT_FOUND",
});

const IGNORE_DIRS = new Set([
  ".git",
  "node_modules",
  "dist",
  "build",
  "coverage",
  ".next",
  ".nuxt",
  ".svelte-kit",
  ".formforge",
]);

const STYLE_EXTS = new Set([".css", ".scss", ".sass"]);
const MARKUP_EXTS = new Set([".html", ".htm", ".vue", ".svelte", ".astro"]);
const SCRIPT_EXTS = new Set([".js", ".mjs", ".cjs", ".ts", ".jsx", ".tsx"]);
const COMPONENT_EXTS = new Set([".jsx", ".tsx", ".vue", ".svelte", ".astro"]);
const FONT_ASSET_EXTS = new Set([".woff2", ".woff", ".ttf", ".otf"]);
const IMAGE_ASSET_EXTS = new Set([".svg", ".png", ".jpg", ".jpeg", ".webp", ".avif", ".ico", ".gif"]);

const CSS_NAMED_COLORS = new Set([
  "black", "white", "red", "green", "blue", "yellow", "orange", "purple", "pink",
  "gray", "grey", "cyan", "magenta", "indigo", "violet", "teal", "navy", "maroon",
  "olive", "lime", "aqua", "fuchsia", "silver", "gold", "coral", "crimson", "ivory",
  "beige", "linen", "snow", "slate", "slategray", "slategrey", "dimgray", "dimgrey",
  "darkgray", "darkgrey", "lightgray", "lightgrey", "whitesmoke", "ghostwhite",
  "aliceblue", "antiquewhite", "bisque", "blanchedalmond", "blueviolet", "brown",
  "burlywood", "cadetblue", "chartreuse", "chocolate", "cornflowerblue", "cornsilk",
  "darkblue", "darkcyan", "darkgoldenrod", "darkgreen", "darkkhaki", "darkmagenta",
  "darkolivegreen", "darkorange", "darkorchid", "darkred", "darksalmon", "darkseagreen",
  "darkslateblue", "darkslategray", "darkslategrey", "darkturquoise", "darkviolet",
  "deeppink", "deepskyblue", "dodgerblue", "firebrick", "floralwhite", "forestgreen",
  "gainsboro", "goldenrod", "greenyellow", "honeydew", "hotpink", "indianred",
  "khaki", "lavender", "lavenderblush", "lawngreen", "lemonchiffon", "lightblue",
  "lightcoral", "lightcyan", "lightgoldenrodyellow", "lightgreen", "lightpink",
  "lightsalmon", "lightseagreen", "lightskyblue", "lightslategray", "lightslategrey",
  "lightsteelblue", "lightyellow", "limegreen", "mediumaquamarine", "mediumblue",
  "mediumorchid", "mediumpurple", "mediumseagreen", "mediumslateblue", "mediumspringgreen",
  "mediumturquoise", "mediumvioletred", "midnightblue", "mintcream", "mistyrose",
  "moccasin", "navajowhite", "oldlace", "olivedrab", "orangered", "orchid",
  "palegoldenrod", "palegreen", "paleturquoise", "palevioletred", "papayawhip",
  "peachpuff", "peru", "plum", "powderblue", "rebeccapurple", "rosybrown", "royalblue",
  "saddlebrown", "salmon", "sandybrown", "seagreen", "seashell", "sienna", "skyblue",
  "slateblue", "springgreen", "steelblue", "tan", "thistle", "tomato", "turquoise",
  "wheat", "yellowgreen", "transparent", "currentcolor",
]);

const MOTION_PACKAGES = [
  "framer-motion",
  "motion",
  "motion/react",
  "gsap",
  "animejs",
  "@react-spring/web",
  "react-spring",
  "lenis",
  "lottie-web",
  "lottie-react",
  "@formkit/auto-animate",
  "auto-animate",
  "popmotion",
];

const COLOR_TOKEN_NAME_RE = /(?:color|bg|background|fg|foreground|text|ink|surface|canvas|brand|accent|primary|secondary|tertiary|muted|subtle|border|ring|outline|danger|error|warning|success|info|neutral|slate|gray|grey|zinc|stone|red|blue|green|amber|emerald|indigo|violet|rose|teal|cyan|orange|yellow|purple|pink)/i;
const COLOR_VALUE_RE = /(?:#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb|color|color-mix)\s*\([^)]*\))/i;
const SPACING_TOKEN_NAME_RE = /(?:space|spacing|gap|gutter|pad|padding|margin|inset|stack|container|width|size-)/i;
const RADIUS_TOKEN_NAME_RE = /(?:radius|rounded|corner)/i;
const SHADOW_TOKEN_NAME_RE = /(?:shadow|elevation|glow)/i;
const TYPOGRAPHY_TOKEN_NAME_RE = /(?:font|type|text-size|leading|line-height|tracking|letter-spacing|weight)/i;
const MOTION_TOKEN_NAME_RE = /(?:duration|ease|easing|motion|transition|anim|delay|timing)/i;
const EXTERNAL_FONT_URL_RE = /https?:\/\/(?:fonts\.googleapis\.com|fonts\.gstatic\.com|use\.typekit\.net|api\.fontshare\.com|fonts\.bunny\.net|rsms\.me\/inter)[^"')\s>]+/gi;

/**
 * Convert filesystem path to POSIX relative path.
 * @param {string} rootDir
 * @param {string} absPath
 * @returns {string}
 */
function toPosixRel(rootDir, absPath) {
  return path.relative(rootDir, absPath).split(path.sep).join("/");
}

/**
 * Build sorted array of 0-based character offsets for the start of each line.
 * @param {string} text
 * @returns {number[]}
 */
function buildLineIndex(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) {
      starts.push(i + 1);
    }
  }
  return starts;
}

/**
 * Compute exact 1-based line number from a character offset.
 * @param {number[]} lineStarts
 * @param {number} offset
 * @returns {number | null}
 */
function getLineAtOffset(lineStarts, offset) {
  if (!Array.isArray(lineStarts) || lineStarts.length === 0 || typeof offset !== "number" || offset < 0) {
    return null;
  }
  let lo = 0;
  let hi = lineStarts.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lineStarts[mid] <= offset) {
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return hi + 1;
}

/**
 * Replace comments with spaces while preserving every newline and exact character offsets.
 * Respects single/double-quoted strings so URLs like https:// are never corrupted.
 * @param {string} text
 * @param {{ allowLineComments?: boolean }} [opts]
 * @returns {string}
 */
function maskCommentsPreserveNewlines(text, { allowLineComments = false } = {}) {
  const out = new Array(text.length);
  let i = 0;
  let inSingle = false;
  let inDouble = false;

  while (i < text.length) {
    const ch = text[i];
    const next = i + 1 < text.length ? text[i + 1] : "";

    if (inSingle) {
      out[i] = ch;
      if (ch === "\\" && i + 1 < text.length) {
        out[i + 1] = text[i + 1];
        i += 2;
        continue;
      }
      if (ch === "'") inSingle = false;
      i += 1;
      continue;
    }

    if (inDouble) {
      out[i] = ch;
      if (ch === "\\" && i + 1 < text.length) {
        out[i + 1] = text[i + 1];
        i += 2;
        continue;
      }
      if (ch === '"') inDouble = false;
      i += 1;
      continue;
    }

    if (ch === "'") {
      inSingle = true;
      out[i] = ch;
      i += 1;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      out[i] = ch;
      i += 1;
      continue;
    }

    if (ch === "/" && next === "*") {
      out[i] = " ";
      out[i + 1] = " ";
      i += 2;
      while (i < text.length) {
        if (text[i] === "*" && i + 1 < text.length && text[i + 1] === "/") {
          out[i] = " ";
          out[i + 1] = " ";
          i += 2;
          break;
        }
        out[i] = text[i] === "\n" ? "\n" : " ";
        i += 1;
      }
      continue;
    }

    if (allowLineComments && ch === "/" && next === "/") {
      while (i < text.length && text[i] !== "\n") {
        out[i] = " ";
        i += 1;
      }
      continue;
    }

    out[i] = ch;
    i += 1;
  }

  return out.join("");
}

/**
 * Create a standardized provenance record.
 * @param {{
 *   property: string,
 *   value: string | null,
 *   sourcePath: string | null,
 *   line: number | null,
 *   scope: string,
 *   method: string,
 *   status?: string,
 *   resolvedValue?: string | null,
 *   count?: number,
 * }} record
 */
function makeRecord({
  property,
  value,
  sourcePath = null,
  line = null,
  scope = "global",
  method = "static-scan",
  status = PROVENANCE_STATUS.OBSERVED,
  resolvedValue = undefined,
  count = undefined,
}) {
  const rec = {
    property,
    value,
    sourcePath,
    line: typeof line === "number" && Number.isInteger(line) && line >= 1 ? line : null,
    scope,
    method,
    status,
  };
  if (resolvedValue !== undefined) rec.resolvedValue = resolvedValue;
  if (count !== undefined) rec.count = count;
  return rec;
}

/**
 * Check whether a scope string represents a theme/dark-mode override rather than base/root scope.
 * @param {string} scope
 * @returns {boolean}
 */
function isThemeOverrideScope(scope) {
  if (!scope) return false;
  return /(?:prefers-color-scheme\s*:\s*(?:dark|light)|\[data-theme\b|\[data-color-scheme\b|\.dark\b|\.light\b|\.theme-[a-z0-9_-]+)/i.test(scope);
}

/**
 * Normalize a CSS scope string for conflict comparison.
 * @param {string} scope
 * @returns {string}
 */
function normalizeScopeKey(scope) {
  return String(scope || "global")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Check whether a value string looks like a concrete color.
 * @param {string} raw
 * @returns {boolean}
 */
function isConcreteColorValue(raw) {
  if (!raw || typeof raw !== "string") return false;
  const trimmed = raw.trim().replace(/\s*!important$/i, "").trim();
  if (COLOR_VALUE_RE.test(trimmed)) return true;
  if (CSS_NAMED_COLORS.has(trimmed.toLowerCase())) return true;
  return false;
}

/**
 * Check whether a value contains unresolved dynamic expressions (calc with var, JS template, etc.).
 * @param {string} raw
 * @returns {boolean}
 */
function hasDynamicExpression(raw) {
  if (!raw || typeof raw !== "string") return false;
  if (/\$\{[^}]+\}/.test(raw)) return true;
  if (/\b(?:calc|clamp|min|max|color-mix)\s*\([^)]*var\(/i.test(raw)) return true;
  if (/\benv\s*\(/i.test(raw)) return true;
  return false;
}

/**
 * Check if a JSON file is likely a design tokens file based on path or top-level keys.
 * @param {string} relPath
 * @returns {boolean}
 */
function isLikelyTokenJsonPath(relPath) {
  const base = path.basename(relPath).toLowerCase();
  if (base === "package.json" || base === "package-lock.json" || base === "tsconfig.json" || base === "jsconfig.json") {
    return false;
  }
  return /(?:token|theme|design|palette|color|style)/i.test(relPath);
}

/**
 * Check if a file path is a tailwind config file.
 * @param {string} relPath
 * @returns {boolean}
 */
function isTailwindConfigPath(relPath) {
  return /(?:^|\/)tailwind\.config\.(?:js|mjs|cjs|ts)$/i.test(relPath);
}

/**
 * Bounded, symlink-safe static directory scanner.
 * @param {string} projectRoot
 * @param {Partial<typeof DEFAULT_SCAN_LIMITS>} [customLimits]
 */
function scanProjectFiles(projectRoot, customLimits = null) {
  const limits = {
    ...DEFAULT_SCAN_LIMITS,
    ...(customLimits && typeof customLimits === "object" ? customLimits : {}),
  };

  const coverage = {
    scannedFiles: 0,
    skippedFiles: 0,
    skippedSymlinks: 0,
    skippedOversizeFiles: 0,
    skippedByDepth: 0,
    truncatedByMaxFiles: false,
    truncatedByMaxTotalBytes: false,
    totalBytesRead: 0,
    limits,
  };

  const textFiles = [];
  const fontAssets = [];
  const imageAssets = [];
  const componentPaths = [];
  const tailwindConfigs = [];
  const tokenJsonFiles = [];
  let packageJsonFile = null;
  let existingDesignMd = null;

  function walk(dir, depth) {
    if (depth > limits.maxDepth) {
      coverage.skippedByDepth += 1;
      return;
    }

    let entries;
    try {
      entries = fs.readdirSync(dir).sort();
    } catch {
      return;
    }

    for (const entry of entries) {
      if (IGNORE_DIRS.has(entry)) continue;
      const full = path.join(dir, entry);

      let stat;
      try {
        stat = fs.lstatSync(full);
      } catch {
        coverage.skippedFiles += 1;
        continue;
      }

      if (stat.isSymbolicLink()) {
        coverage.skippedSymlinks += 1;
        continue;
      }

      if (stat.isDirectory()) {
        if (coverage.scannedFiles >= limits.maxFiles) {
          coverage.truncatedByMaxFiles = true;
          continue;
        }
        walk(full, depth + 1);
        continue;
      }

      if (!stat.isFile()) continue;

      const rel = toPosixRel(projectRoot, full);
      const ext = path.extname(entry).toLowerCase();
      const baseLower = entry.toLowerCase();

      if (FONT_ASSET_EXTS.has(ext)) {
        fontAssets.push({ rel, bytes: stat.size });
        continue;
      }
      if (IMAGE_ASSET_EXTS.has(ext)) {
        imageAssets.push({ rel, bytes: stat.size });
        continue;
      }

      const isComponent =
        COMPONENT_EXTS.has(ext) ||
        (/(?:^|\/)(?:components?|pages?|views?|app|sections?|layouts?|ui)\//i.test(rel) &&
          (SCRIPT_EXTS.has(ext) || MARKUP_EXTS.has(ext)));
      if (isComponent && componentPaths.length < limits.maxComponents) {
        componentPaths.push(rel);
      }

      const isPkgJson = rel === "package.json";
      const isExistingDesign = baseLower === "design.md" && !rel.startsWith(".formforge/");
      const isTwConfig = isTailwindConfigPath(rel);
      const isTokenJson = ext === ".json" && isLikelyTokenJsonPath(rel);
      const isInspectableText =
        STYLE_EXTS.has(ext) ||
        MARKUP_EXTS.has(ext) ||
        SCRIPT_EXTS.has(ext) ||
        isPkgJson ||
        isExistingDesign ||
        isTwConfig ||
        isTokenJson;

      if (!isInspectableText) {
        coverage.skippedFiles += 1;
        continue;
      }

      if (coverage.scannedFiles >= limits.maxFiles) {
        coverage.truncatedByMaxFiles = true;
        coverage.skippedFiles += 1;
        continue;
      }

      if (stat.size > limits.maxBytesPerFile) {
        coverage.skippedOversizeFiles += 1;
        coverage.skippedFiles += 1;
        continue;
      }

      if (coverage.totalBytesRead + stat.size > limits.maxTotalBytes) {
        coverage.truncatedByMaxTotalBytes = true;
        coverage.skippedFiles += 1;
        continue;
      }

      let content;
      try {
        content = fs.readFileSync(full, "utf8");
      } catch {
        coverage.skippedFiles += 1;
        continue;
      }

      coverage.scannedFiles += 1;
      coverage.totalBytesRead += Buffer.byteLength(content, "utf8");

      const fileObj = {
        abs: full,
        rel,
        ext,
        bytes: stat.size,
        content,
        lineStarts: buildLineIndex(content),
      };

      if (isPkgJson) {
        packageJsonFile = fileObj;
      } else if (isExistingDesign && !existingDesignMd) {
        existingDesignMd = fileObj;
      } else if (isTwConfig) {
        tailwindConfigs.push(fileObj);
      } else if (isTokenJson) {
        tokenJsonFiles.push(fileObj);
      } else {
        textFiles.push(fileObj);
      }
    }
  }

  walk(projectRoot, 0);

  return {
    coverage,
    textFiles,
    fontAssets,
    imageAssets,
    componentPaths,
    tailwindConfigs,
    tokenJsonFiles,
    packageJsonFile,
    existingDesignMd,
  };
}

/**
 * Lightweight brace-tracking CSS/SCSS block parser.
 * Produces declarations with exact 1-based line numbers and enclosing scope chains,
 * plus at-rules (@media, @keyframes, @font-face, @theme, @import).
 *
 * @param {string} rawText
 * @param {number[]} lineStarts
 * @param {number} [baseOffset=0]
 * @param {{ isScss?: boolean }} [opts]
 */
function parseCssBlocks(rawText, lineStarts, baseOffset = 0, { isScss = false } = {}) {
  const masked = maskCommentsPreserveNewlines(rawText, { allowLineComments: isScss });
  const declarations = [];
  const scssVariables = [];
  const mediaQueries = [];
  const keyframes = [];
  const fontFaces = [];
  const themeSelectors = [];
  const imports = [];
  let hasTailwindV4Import = false;
  let hasTailwindV4Theme = false;
  let hasTailwindV3Directive = false;

  const stack = [];
  let tokenStart = 0;
  let inSingle = false;
  let inDouble = false;

  function currentScope() {
    if (stack.length === 0) return "global";
    return stack.map((s) => s.header).join(" > ");
  }

  function recordAtRuleHeader(header, absOffset) {
    const line = getLineAtOffset(lineStarts, absOffset);
    if (/^@media\b/i.test(header)) {
      mediaQueries.push({ query: header, line, offset: absOffset });
    } else if (/^@keyframes\b/i.test(header)) {
      const m = header.match(/^@keyframes\s+([a-zA-Z0-9_-]+)/i);
      if (m) {
        keyframes.push({ name: m[1], line, offset: absOffset });
      }
    } else if (/^@theme\b/i.test(header)) {
      hasTailwindV4Theme = true;
    }
    if (isThemeOverrideScope(header)) {
      themeSelectors.push({ selector: header, line, offset: absOffset });
    }
  }

  function processStatement(stmtRaw, stmtStartOffset) {
    const trimmed = stmtRaw.trim();
    if (!trimmed) return;
    const leadingWs = stmtRaw.length - stmtRaw.trimStart().length;
    const absOffset = baseOffset + stmtStartOffset + leadingWs;
    const line = getLineAtOffset(lineStarts, absOffset);

    if (/^@import\b/i.test(trimmed)) {
      imports.push({ statement: trimmed, line });
      if (/['"]tailwindcss['"]/i.test(trimmed)) {
        hasTailwindV4Import = true;
      }
      return;
    }
    if (/^@tailwind\b/i.test(trimmed)) {
      hasTailwindV3Directive = true;
      return;
    }

    // SCSS $variable: value
    if (isScss && trimmed.startsWith("$")) {
      const colonIdx = trimmed.indexOf(":");
      if (colonIdx > 1) {
        const name = trimmed.slice(0, colonIdx).trim();
        const value = trimmed.slice(colonIdx + 1).trim();
        if (/^\$[a-zA-Z0-9_-]+$/.test(name) && value) {
          scssVariables.push({
            name,
            value,
            line,
            scope: currentScope(),
          });
        }
      }
      return;
    }

    // CSS declaration: property: value
    const colonIdx = trimmed.indexOf(":");
    if (colonIdx > 0) {
      const prop = trimmed.slice(0, colonIdx).trim();
      const val = trimmed.slice(colonIdx + 1).trim();
      // Ignore pseudo-selectors or malformed fragments
      if (/^(?:--[a-zA-Z0-9_-]+|[a-zA-Z-]+)$/.test(prop) && val.length > 0) {
        const scope = currentScope();
        const isFontFace = stack.some((s) => /^@font-face\b/i.test(s.header));
        const isThemeBlock = stack.some((s) => /^@theme\b/i.test(s.header));
        declarations.push({
          property: prop,
          value: val,
          line,
          scope,
          isFontFace,
          isThemeBlock,
        });
        if (isFontFace) {
          const ffFrame = [...stack].reverse().find((s) => /^@font-face\b/i.test(s.header));
          if (ffFrame && ffFrame.fontFaceObj) {
            ffFrame.fontFaceObj.props[prop.toLowerCase()] = val;
          }
        }
      }
    }
  }

  for (let i = 0; i < masked.length; i += 1) {
    const ch = masked[i];
    if (inSingle) {
      if (ch === "\\" && i + 1 < masked.length) {
        i += 1;
      } else if (ch === "'") {
        inSingle = false;
      }
      continue;
    }
    if (inDouble) {
      if (ch === "\\" && i + 1 < masked.length) {
        i += 1;
      } else if (ch === '"') {
        inDouble = false;
      }
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      continue;
    }

    if (ch === "{") {
      const headerRaw = masked.slice(tokenStart, i);
      const header = headerRaw.replace(/\s+/g, " ").trim();
      const leadingWs = headerRaw.length - headerRaw.trimStart().length;
      const absOffset = baseOffset + tokenStart + leadingWs;
      const line = getLineAtOffset(lineStarts, absOffset);

      let fontFaceObj = null;
      if (/^@font-face\b/i.test(header)) {
        fontFaceObj = { line, props: {} };
        fontFaces.push(fontFaceObj);
      }

      if (header) {
        recordAtRuleHeader(header, absOffset);
      }
      stack.push({ header: header || "anonymous", fontFaceObj });
      tokenStart = i + 1;
    } else if (ch === ";") {
      const stmt = masked.slice(tokenStart, i);
      processStatement(stmt, tokenStart);
      tokenStart = i + 1;
    } else if (ch === "}") {
      const stmt = masked.slice(tokenStart, i);
      processStatement(stmt, tokenStart);
      stack.pop();
      tokenStart = i + 1;
    }
  }

  return {
    declarations,
    scssVariables,
    mediaQueries,
    keyframes,
    fontFaces,
    themeSelectors,
    imports,
    hasTailwindV4Import,
    hasTailwindV4Theme,
    hasTailwindV3Directive,
  };
}

/**
 * Statically parse tailwind.config.* using text/regex only (NEVER executes JS/TS).
 * @param {{ rel: string, content: string, lineStarts: number[] }} file
 */
function parseTailwindConfigStatic(file) {
  const masked = maskCommentsPreserveNewlines(file.content, { allowLineComments: true });
  const colors = [];
  const fonts = [];
  const spacing = [];
  const radii = [];
  const shadows = [];
  const breakpoints = [];
  let darkMode = null;

  const dmMatch = masked.match(/\bdarkMode\s*:\s*(?:['"]([^'"]+)['"]|\[\s*['"]([^'"]+)['"](?:\s*,\s*['"]([^'"]+)['"])?\s*\])/);
  if (dmMatch) {
    const modeVal = dmMatch[1] || [dmMatch[2], dmMatch[3]].filter(Boolean).join(", ");
    darkMode = makeRecord({
      property: "darkMode",
      value: modeVal,
      sourcePath: file.rel,
      line: getLineAtOffset(file.lineStarts, dmMatch.index),
      scope: "tailwind.config",
      method: "tailwind-config-static",
      status: PROVENANCE_STATUS.OBSERVED,
    });
  }

  /**
   * Extract a balanced brace block following a property name like `colors:` or `fontFamily:`.
   */
  function findNamedBlocks(propName) {
    const results = [];
    const re = new RegExp(`\\b${propName}\\s*:\\s*\\{`, "g");
    let m;
    while ((m = re.exec(masked)) !== null) {
      let depth = 1;
      let i = m.index + m[0].length;
      while (i < masked.length && depth > 0) {
        if (masked[i] === "{") depth += 1;
        else if (masked[i] === "}") depth -= 1;
        i += 1;
      }
      if (depth === 0) {
        results.push({
          body: masked.slice(m.index + m[0].length, i - 1),
          bodyOffset: m.index + m[0].length,
        });
      }
    }
    return results;
  }

  // Colors: string values inside `colors: { ... }`
  for (const blk of findNamedBlocks("colors")) {
    const entryRe = /(['"]?[a-zA-Z0-9_-]+['"]?)\s*:\s*(['"`])([^'"`\n]+)\2/g;
    let m;
    while ((m = entryRe.exec(blk.body)) !== null) {
      const key = m[1].replace(/^['"]|['"]$/g, "");
      const val = m[3].trim();
      const line = getLineAtOffset(file.lineStarts, blk.bodyOffset + m.index);
      const isDyn = hasDynamicExpression(val);
      colors.push(makeRecord({
        property: `tailwind.colors.${key}`,
        value: val,
        sourcePath: file.rel,
        line,
        scope: "tailwind.config",
        method: "tailwind-config-static",
        status: isDyn ? PROVENANCE_STATUS.UNRESOLVED : PROVENANCE_STATUS.OBSERVED,
      }));
    }
  }

  // Font families: `fontFamily: { sans: ['Inter', 'sans-serif'] }`
  for (const blk of findNamedBlocks("fontFamily")) {
    const entryRe = /(['"]?[a-zA-Z0-9_-]+['"]?)\s*:\s*(?:\[([^\]]+)\]|(['"])([^'"\n]+)\3)/g;
    let m;
    while ((m = entryRe.exec(blk.body)) !== null) {
      const key = m[1].replace(/^['"]|['"]$/g, "");
      const val = (m[2] || m[4] || "").replace(/\s+/g, " ").trim();
      const line = getLineAtOffset(file.lineStarts, blk.bodyOffset + m.index);
      fonts.push(makeRecord({
        property: `tailwind.fontFamily.${key}`,
        value: val,
        sourcePath: file.rel,
        line,
        scope: "tailwind.config",
        method: "tailwind-config-static",
        status: PROVENANCE_STATUS.OBSERVED,
      }));
    }
  }

  for (const [propName, target, prefix] of [
    ["spacing", spacing, "tailwind.spacing"],
    ["borderRadius", radii, "tailwind.borderRadius"],
    ["boxShadow", shadows, "tailwind.boxShadow"],
    ["screens", breakpoints, "tailwind.screens"],
  ]) {
    for (const blk of findNamedBlocks(propName)) {
      const entryRe = /(['"]?[a-zA-Z0-9_.-]+['"]?)\s*:\s*(['"])([^'"\n]+)\2/g;
      let m;
      while ((m = entryRe.exec(blk.body)) !== null) {
        const key = m[1].replace(/^['"]|['"]$/g, "");
        const val = m[3].trim();
        const line = getLineAtOffset(file.lineStarts, blk.bodyOffset + m.index);
        target.push(makeRecord({
          property: `${prefix}.${key}`,
          value: val,
          sourcePath: file.rel,
          line,
          scope: "tailwind.config",
          method: "tailwind-config-static",
          status: PROVENANCE_STATUS.OBSERVED,
        }));
      }
    }
  }

  return { darkMode, colors, fonts, spacing, radii, shadows, breakpoints };
}

/**
 * Find approximate exact line number of a JSON leaf key/value in raw JSON text.
 * Returns null if not uniquely locatable (never fabricates a line number).
 * @param {string} rawText
 * @param {number[]} lineStarts
 * @param {string} key
 * @param {string} value
 * @returns {number | null}
 */
function findJsonKeyLine(rawText, lineStarts, key, value) {
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const escapedVal = String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const exactRe = new RegExp(`"${escapedKey}"\\s*:\\s*"${escapedVal}"`);
  const m = exactRe.exec(rawText);
  if (m) return getLineAtOffset(lineStarts, m.index);
  const keyRe = new RegExp(`"${escapedKey}"\\s*:`);
  const km = keyRe.exec(rawText);
  return km ? getLineAtOffset(lineStarts, km.index) : null;
}

/**
 * Statically parse a design-tokens JSON file (supports W3C DTCG $value/$type or nested key/value maps).
 * @param {{ rel: string, content: string, lineStarts: number[] }} file
 */
function parseDesignTokenJson(file) {
  let parsed;
  try {
    parsed = JSON.parse(file.content);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;

  const entries = [];
  function walkObj(obj, keyPath, depth = 0) {
    if (depth > 64 || !obj || typeof obj !== "object" || Array.isArray(obj)) return;
    if (Object.prototype.hasOwnProperty.call(obj, "$value") || Object.prototype.hasOwnProperty.call(obj, "value")) {
      const val = obj.$value ?? obj.value;
      const type = obj.$type ?? obj.type ?? null;
      if (typeof val === "string" || typeof val === "number") {
        const lastKey = keyPath[keyPath.length - 1] || "token";
        entries.push({
          tokenPath: keyPath.join("."),
          value: String(val),
          type: type ? String(type) : null,
          line: findJsonKeyLine(file.content, file.lineStarts, lastKey, String(val)),
        });
      }
      return;
    }
    for (const [k, v] of Object.entries(obj)) {
      if (k.startsWith("$")) continue;
      if (typeof v === "string" || typeof v === "number") {
        entries.push({
          tokenPath: [...keyPath, k].join("."),
          value: String(v),
          type: null,
          line: findJsonKeyLine(file.content, file.lineStarts, k, String(v)),
        });
      } else if (v && typeof v === "object" && !Array.isArray(v)) {
        walkObj(v, [...keyPath, k], depth + 1);
      }
    }
  }

  walkObj(parsed, [], 0);
  return entries.length > 0 ? entries : null;
}

/**
 * Resolve CSS `var(--name)` references recursively up to maxDepth.
 * @param {string} rawValue
 * @param {Map<string, string>} varMap
 * @param {number} [maxDepth=8]
 * @returns {{ resolved: string, unresolvedVars: string[], circular: boolean }}
 */
function resolveCssVarValue(rawValue, varMap, maxDepth = 8) {
  let current = rawValue;
  const unresolvedVars = [];
  let circular = false;

  for (let depth = 0; depth < maxDepth; depth += 1) {
    let changed = false;
    current = current.replace(/var\(\s*(--[a-zA-Z0-9_-]+)\s*(?:,\s*([^)]+))?\)/g, (full, varName, fallback) => {
      if (varMap.has(varName)) {
        const target = varMap.get(varName);
        if (target && target.includes(`var(${varName})`)) {
          circular = true;
          return full;
        }
        changed = true;
        return target;
      }
      if (fallback !== undefined && fallback.trim().length > 0) {
        changed = true;
        return fallback.trim();
      }
      if (!unresolvedVars.includes(varName)) {
        unresolvedVars.push(varName);
      }
      return full;
    });
    if (!changed) break;
    if (depth === maxDepth - 1 && /var\(\s*--/.test(current)) {
      circular = true;
    }
  }

  return { resolved: current, unresolvedVars, circular };
}

/**
 * Detect frameworks, styling systems, component libraries, icon libraries, and animation libraries
 * statically from package.json and file signatures.
 */
const INSPECTOR_LABEL_MAP = {
  react: "React",
  nextjs: "Next.js",
  vue: "Vue",
  nuxt: "Nuxt",
  svelte: "Svelte",
  sveltekit: "SvelteKit",
  astro: "Astro",
  solid: "SolidJS",
  angular: "Angular",
  vite: "Vite",
  "plain-html": "Plain HTML/CSS/JS",
  "plain-css": "Plain CSS",
  "css-modules": "CSS Modules",
  sass: "Sass/SCSS",
  tailwind: "Tailwind CSS",
  "tailwind-v4": "Tailwind CSS v4 (@theme)",
  "styled-components": "Styled Components",
  emotion: "Emotion",
  "framework-scoped": "Framework-scoped CSS",
  "radix-ui": "Radix UI",
  "base-ui": "Base UI",
  "reka-ui": "Reka UI",
  "ark-ui": "Ark UI",
  "headless-ui": "Headless UI",
  "shadcn-local": "shadcn/ui (local)",
  mui: "Material UI",
  "chakra-ui": "Chakra UI",
  mantine: "Mantine",
  antd: "Ant Design",
};

function normalizeInspectionEntries(entries) {
  const out = [];
  for (const item of Array.isArray(entries) ? entries : []) {
    if (typeof item === "string" && item.trim()) {
      out.push(INSPECTOR_LABEL_MAP[item] || item);
    } else if (item && typeof item === "object") {
      const raw = item.name || item.id;
      if (typeof raw === "string" && raw.trim()) {
        out.push(INSPECTOR_LABEL_MAP[raw] || raw);
      }
    }
  }
  return out;
}

function detectArchitecture({ packageJsonData, textFiles, tailwindConfigs, cssFeatures, projectInspection }) {
  const frameworks = new Set(normalizeInspectionEntries(projectInspection?.frameworks));
  const stylingSystems = new Set(normalizeInspectionEntries(projectInspection?.stylingSystems));
  const componentLibraries = new Set(normalizeInspectionEntries(projectInspection?.componentLibraries));
  const iconLibraries = new Set(normalizeInspectionEntries(projectInspection?.iconLibraries));
  const animationLibraries = new Set(normalizeInspectionEntries(projectInspection?.animationLibraries));

  const allDeps = {
    ...(packageJsonData?.dependencies || {}),
    ...(packageJsonData?.devDependencies || {}),
    ...(packageJsonData?.peerDependencies || {}),
  };
  const depNames = Object.keys(allDeps);

  const fwMap = [
    ["next", "Next.js"],
    ["nuxt", "Nuxt"],
    ["@sveltejs/kit", "SvelteKit"],
    ["svelte", "Svelte"],
    ["astro", "Astro"],
    ["react", "React"],
    ["vue", "Vue"],
    ["@angular/core", "Angular"],
    ["solid-js", "SolidJS"],
    ["@remix-run/react", "Remix"],
    ["vite", "Vite"],
  ];
  for (const [pkg, label] of fwMap) {
    if (Object.prototype.hasOwnProperty.call(allDeps, pkg)) frameworks.add(label);
  }

  const styleMap = [
    ["tailwindcss", "Tailwind CSS"],
    ["sass", "SCSS/Sass"],
    ["styled-components", "styled-components"],
    ["@emotion/react", "Emotion"],
    ["@vanilla-extract/css", "Vanilla Extract"],
    ["unocss", "UnoCSS"],
    ["postcss", "PostCSS"],
  ];
  for (const [pkg, label] of styleMap) {
    if (Object.prototype.hasOwnProperty.call(allDeps, pkg)) stylingSystems.add(label);
  }

  for (const dep of depNames) {
    if (dep.startsWith("@radix-ui/")) componentLibraries.add("Radix UI");
    if (dep.startsWith("@mui/")) componentLibraries.add("Material UI");
    if (dep.startsWith("@chakra-ui/")) componentLibraries.add("Chakra UI");
    if (dep === "antd") componentLibraries.add("Ant Design");
    if (dep.startsWith("@headlessui/")) componentLibraries.add("Headless UI");
    if (dep === "daisyui") componentLibraries.add("DaisyUI");
    if (dep === "lucide-react" || dep === "lucide-vue-next" || dep === "lucide-svelte") iconLibraries.add("Lucide");
    if (dep === "@heroicons/react" || dep === "@heroicons/vue") iconLibraries.add("Heroicons");
    if (dep.startsWith("@phosphor-icons/") || dep === "phosphor-react") iconLibraries.add("Phosphor Icons");
    if (dep === "@tabler/icons-react") iconLibraries.add("Tabler Icons");
    if (MOTION_PACKAGES.includes(dep)) animationLibraries.add(dep);
  }

  if (cssFeatures.hasTailwindV4Theme || cssFeatures.hasTailwindV4Import) {
    stylingSystems.add("Tailwind CSS v4 (@theme)");
  }
  if (tailwindConfigs.length > 0 || cssFeatures.hasTailwindV3Directive) {
    stylingSystems.add("Tailwind CSS (config)");
  }
  if (textFiles.some((f) => /\.module\.(?:css|scss|sass)$/i.test(f.rel))) {
    stylingSystems.add("CSS Modules");
  }
  if (textFiles.some((f) => f.ext === ".scss" || f.ext === ".sass")) {
    stylingSystems.add("SCSS/Sass");
  }
  if (cssFeatures.hasCustomProperties) {
    stylingSystems.add("CSS Custom Properties");
  }
  if (stylingSystems.size === 0 && textFiles.some((f) => f.ext === ".css")) {
    stylingSystems.add("Plain CSS");
  }

  if (frameworks.size === 0) {
    if (textFiles.some((f) => f.ext === ".vue")) frameworks.add("Vue");
    else if (textFiles.some((f) => f.ext === ".svelte")) frameworks.add("Svelte");
    else if (textFiles.some((f) => f.ext === ".astro")) frameworks.add("Astro");
    else if (textFiles.some((f) => f.ext === ".jsx" || f.ext === ".tsx")) frameworks.add("React/JSX");
    else if (textFiles.some((f) => f.ext === ".html" || f.ext === ".htm")) frameworks.add("HTML/CSS/JS");
  }

  return {
    frameworks: [...frameworks].sort(),
    stylingSystems: [...stylingSystems].sort(),
    componentLibraries: [...componentLibraries].sort(),
    iconLibraries: [...iconLibraries].sort(),
    animationLibraries: [...animationLibraries].sort(),
  };
}

/**
 * Format a single provenance record as a compact markdown citation suffix.
 * @param {{ sourcePath?: string | null, line?: number | null, scope?: string, status?: string }} rec
 * @returns {string}
 */
function formatCitation(rec) {
  const loc = rec.sourcePath
    ? rec.line !== null && rec.line !== undefined
      ? `\`${rec.sourcePath}:${rec.line}\``
      : `\`${rec.sourcePath}\``
    : "`unknown`";
  const scopePart = rec.scope && rec.scope !== "global" ? ` (${rec.scope})` : "";
  return `${loc}${scopePart} [${rec.status}]`;
}

/**
 * Render the evidence-backed DESIGN.md with all 16 required Section 57 headings.
 */
function renderDesignMarkdown(result) {
  const {
    projectIdentity,
    architecture,
    colors,
    typography,
    spacing,
    geometry,
    shadows,
    layout,
    components,
    motion,
    themes,
    existingAssets,
    preservationRecommendations,
    conflicts,
    unresolved,
    inspectionCoverage,
    sourceEvidence,
  } = result;

  const lines = [];

  // H1
  lines.push("# Existing Project Design System");
  lines.push("");

  // 1. Project identity
  lines.push("## Project identity");
  lines.push("");
  lines.push(`- **Name:** \`${projectIdentity.name}\``);
  if (projectIdentity.version) {
    lines.push(`- **Version:** \`${projectIdentity.version}\``);
  }
  lines.push(`- **Project Root:** \`${projectIdentity.projectRoot}\``);
  lines.push(`- **Existing DESIGN.md:** ${existingAssets.existingDesignMd ? `\`${existingAssets.existingDesignMd}\` (preserved read-only)` : "_None observed (`NOT_FOUND`)_"}`);
  lines.push(`- **Inspection Coverage:** ${inspectionCoverage.scannedFiles} files scanned (${inspectionCoverage.totalBytesRead} bytes), ${inspectionCoverage.skippedFiles} skipped, ${inspectionCoverage.skippedSymlinks} symlinks skipped.`);
  lines.push("");

  // 2. Framework and styling architecture
  lines.push("## Framework and styling architecture");
  lines.push("");
  lines.push(`- **Frameworks:** ${architecture.frameworks.length ? architecture.frameworks.map((x) => `\`${x}\``).join(", ") : "_None observed (`NOT_FOUND`)_"}`);
  lines.push(`- **Styling Systems:** ${architecture.stylingSystems.length ? architecture.stylingSystems.map((x) => `\`${x}\``).join(", ") : "_None observed (`NOT_FOUND`)_"}`);
  lines.push(`- **Component Libraries:** ${architecture.componentLibraries.length ? architecture.componentLibraries.map((x) => `\`${x}\``).join(", ") : "_None observed (`NOT_FOUND`)_"}`);
  lines.push(`- **Icon Libraries:** ${architecture.iconLibraries.length ? architecture.iconLibraries.map((x) => `\`${x}\``).join(", ") : "_None observed (`NOT_FOUND`)_"}`);
  lines.push(`- **Motion Libraries:** ${architecture.animationLibraries.length ? architecture.animationLibraries.map((x) => `\`${x}\``).join(", ") : "_None observed (`NOT_FOUND`)_"}`);
  lines.push("");

  // 3. Observed brand colors
  lines.push("## Observed brand colors");
  lines.push("");
  if (colors.observedPalette.length > 0) {
    for (const item of colors.observedPalette.slice(0, 20)) {
      lines.push(`- \`${item.value}\` (${item.count} occurrence${item.count === 1 ? "" : "s"}) — ${formatCitation(item)}`);
    }
  } else {
    lines.push("- _No literal color values observed (`NOT_FOUND`)._");
  }
  lines.push("");

  // 4. Semantic color tokens
  lines.push("## Semantic color tokens");
  lines.push("");
  if (colors.semanticTokens.length > 0) {
    for (const tok of colors.semanticTokens.slice(0, 40)) {
      const resolvedNote = tok.resolvedValue && tok.resolvedValue !== tok.value ? ` -> \`${tok.resolvedValue}\`` : "";
      lines.push(`- \`${tok.property}\`: \`${tok.value}\`${resolvedNote} — ${formatCitation(tok)}`);
    }
  } else {
    lines.push("- _No semantic color tokens observed (`NOT_FOUND`)._");
  }
  lines.push("");

  // 5. Typography
  lines.push("## Typography");
  lines.push("");
  if (typography.fontFamilies.length > 0) {
    lines.push("### Font families");
    lines.push("");
    for (const f of typography.fontFamilies.slice(0, 20)) {
      lines.push(`- \`${f.property}\`: \`${f.value}\` — ${formatCitation(f)}`);
    }
    lines.push("");
  }
  if (typography.fontFaces.length > 0) {
    lines.push("### @font-face declarations");
    lines.push("");
    for (const ff of typography.fontFaces.slice(0, 15)) {
      lines.push(`- \`${ff.value}\` — ${formatCitation(ff)}`);
    }
    lines.push("");
  }
  if (typography.scaleAndMetrics.length > 0) {
    lines.push("### Sizes, weights, leading, and tracking");
    lines.push("");
    for (const m of typography.scaleAndMetrics.slice(0, 25)) {
      lines.push(`- \`${m.property}\`: \`${m.value}\` — ${formatCitation(m)}`);
    }
    lines.push("");
  }
  if (typography.externalFontUrls.length > 0) {
    lines.push("### External font sources");
    lines.push("");
    for (const u of typography.externalFontUrls.slice(0, 10)) {
      lines.push(`- \`${u.value}\` — ${formatCitation(u)}`);
    }
    lines.push("");
  }
  if (
    typography.fontFamilies.length === 0 &&
    typography.fontFaces.length === 0 &&
    typography.scaleAndMetrics.length === 0 &&
    typography.externalFontUrls.length === 0
  ) {
    lines.push("- _No typography declarations observed (`NOT_FOUND`)._");
    lines.push("");
  }

  // 6. Spacing
  lines.push("## Spacing");
  lines.push("");
  if (spacing.tokens.length > 0) {
    for (const tok of spacing.tokens.slice(0, 25)) {
      lines.push(`- \`${tok.property}\`: \`${tok.value}\` — ${formatCitation(tok)}`);
    }
  }
  if (spacing.recurringValues.length > 0) {
    for (const rec of spacing.recurringValues.slice(0, 20)) {
      lines.push(`- \`${rec.property}: ${rec.value}\` (${rec.count} occurrence${rec.count === 1 ? "" : "s"}) — ${formatCitation(rec)}`);
    }
  }
  if (spacing.tokens.length === 0 && spacing.recurringValues.length === 0) {
    lines.push("- _No spacing tokens or recurring spacing declarations observed (`NOT_FOUND`)._");
  }
  lines.push("");

  // 7. Geometry and borders
  lines.push("## Geometry and borders");
  lines.push("");
  if (geometry.radii.length > 0) {
    for (const r of geometry.radii.slice(0, 20)) {
      lines.push(`- \`${r.property}\`: \`${r.value}\` — ${formatCitation(r)}`);
    }
  }
  if (geometry.borderWidths.length > 0) {
    for (const b of geometry.borderWidths.slice(0, 15)) {
      lines.push(`- \`${b.property}\`: \`${b.value}\` — ${formatCitation(b)}`);
    }
  }
  if (geometry.radii.length === 0 && geometry.borderWidths.length === 0) {
    lines.push("- _No border-radius or border-width conventions observed (`NOT_FOUND`)._");
  }
  lines.push("");

  // 8. Shadows and materials
  lines.push("## Shadows and materials");
  lines.push("");
  if (shadows.length > 0) {
    for (const s of shadows.slice(0, 20)) {
      lines.push(`- \`${s.property}\`: \`${s.value}\` — ${formatCitation(s)}`);
    }
  } else {
    lines.push("- _No box-shadow, elevation, or material surface declarations observed (`NOT_FOUND`)._");
  }
  lines.push("");

  // 9. Layout conventions
  lines.push("## Layout conventions");
  lines.push("");
  if (layout.containers.length > 0) {
    for (const c of layout.containers.slice(0, 15)) {
      lines.push(`- Container \`${c.property}\`: \`${c.value}\` — ${formatCitation(c)}`);
    }
  }
  if (layout.breakpoints.length > 0) {
    for (const bp of layout.breakpoints.slice(0, 15)) {
      lines.push(`- Breakpoint \`${bp.value}\` — ${formatCitation(bp)}`);
    }
  }
  if (layout.gridConventions.length > 0) {
    for (const g of layout.gridConventions.slice(0, 15)) {
      lines.push(`- Grid/Layout \`${g.property}\`: \`${g.value}\` — ${formatCitation(g)}`);
    }
  }
  if (
    layout.containers.length === 0 &&
    layout.breakpoints.length === 0 &&
    layout.gridConventions.length === 0
  ) {
    lines.push("- _No container widths, breakpoints, or grid conventions observed (`NOT_FOUND`)._");
  }
  lines.push("");

  // 10. Components
  lines.push("## Components");
  lines.push("");
  if (components.length > 0) {
    for (const comp of components.slice(0, 50)) {
      lines.push(`- \`${comp}\``);
    }
  } else {
    lines.push("- _No component or page modules observed (`NOT_FOUND`)._");
  }
  lines.push("");

  // 11. Motion conventions
  lines.push("## Motion conventions");
  lines.push("");
  if (motion.durationsAndEasings.length > 0) {
    for (const d of motion.durationsAndEasings.slice(0, 20)) {
      lines.push(`- \`${d.property}\`: \`${d.value}\` — ${formatCitation(d)}`);
    }
  }
  if (motion.keyframes.length > 0) {
    for (const kf of motion.keyframes.slice(0, 20)) {
      lines.push(`- \`@keyframes ${kf.value}\` — ${formatCitation(kf)}`);
    }
  }
  if (motion.libraryImports.length > 0) {
    for (const imp of motion.libraryImports.slice(0, 10)) {
      lines.push(`- Motion library import \`${imp.value}\` — ${formatCitation(imp)}`);
    }
  }
  if (motion.reducedMotion.length > 0) {
    for (const rm of motion.reducedMotion.slice(0, 10)) {
      lines.push(`- Reduced motion \`${rm.value}\` — ${formatCitation(rm)}`);
    }
  } else {
    lines.push("- **Reduced Motion Support:** _Not observed (`NOT_FOUND`)._");
  }
  if (
    motion.durationsAndEasings.length === 0 &&
    motion.keyframes.length === 0 &&
    motion.libraryImports.length === 0 &&
    motion.reducedMotion.length === 0
  ) {
    lines.push("- _No motion conventions observed (`NOT_FOUND`)._");
  }
  lines.push("");

  // 12. Themes
  lines.push("## Themes");
  lines.push("");
  if (themes.selectors.length > 0) {
    for (const sel of themes.selectors.slice(0, 15)) {
      lines.push(`- Theme selector \`${sel.value}\` — ${formatCitation(sel)}`);
    }
  }
  if (themes.overrides.length > 0) {
    for (const ov of themes.overrides.slice(0, 25)) {
      lines.push(`- Override \`${ov.property}\`: \`${ov.value}\` — ${formatCitation(ov)}`);
    }
  }
  if (themes.selectors.length === 0 && themes.overrides.length === 0) {
    lines.push("- _No dark-mode or multi-theme overrides observed (`NOT_FOUND`)._");
  }
  lines.push("");

  // 13. Existing assets
  lines.push("## Existing assets");
  lines.push("");
  lines.push(`- **Font Files (${existingAssets.fonts.length}):** ${existingAssets.fonts.length ? existingAssets.fonts.slice(0, 12).map((f) => `\`${f.value}\``).join(", ") : "_None observed_"}`);
  lines.push(`- **Image / SVG Assets (${existingAssets.images.length}):** ${existingAssets.images.length ? existingAssets.images.slice(0, 12).map((f) => `\`${f.value}\``).join(", ") : "_None observed_"}`);
  lines.push(`- **Tailwind Configs (${existingAssets.tailwindConfigs.length}):** ${existingAssets.tailwindConfigs.length ? existingAssets.tailwindConfigs.map((f) => `\`${f}\``).join(", ") : "_None observed_"}`);
  lines.push(`- **Design Token JSON Files (${existingAssets.tokenJsonFiles.length}):** ${existingAssets.tokenJsonFiles.length ? existingAssets.tokenJsonFiles.map((f) => `\`${f}\``).join(", ") : "_None observed_"}`);
  lines.push("");

  // 14. Preservation recommendations
  lines.push("## Preservation recommendations");
  lines.push("");
  if (preservationRecommendations.length > 0) {
    for (const rec of preservationRecommendations) {
      lines.push(`- ${rec}`);
    }
  } else {
    lines.push("- _No specific preservation constraints detected; establish a clean semantic token layer._");
  }
  lines.push("");

  // 15. Conflicting or unresolved information
  lines.push("## Conflicting or unresolved information");
  lines.push("");
  if (conflicts.length > 0) {
    lines.push("### Conflicting token definitions");
    lines.push("");
    for (const c of conflicts.slice(0, 25)) {
      const variants = c.occurrences.map((o) => `\`${o.value}\` at \`${o.sourcePath}:${o.line ?? "?"}\``).join(" vs ");
      lines.push(`- \`${c.property}\` in scope \`${c.scope}\`: ${variants} [CONFLICTING]`);
    }
    lines.push("");
  }
  if (unresolved.length > 0) {
    lines.push("### Unresolved expressions");
    lines.push("");
    for (const u of unresolved.slice(0, 25)) {
      lines.push(`- \`${u.property}\`: \`${u.value}\` — ${formatCitation(u)}`);
    }
    lines.push("");
  }
  if (conflicts.length === 0 && unresolved.length === 0) {
    lines.push("- _No conflicting token definitions or unresolved expressions detected._");
    lines.push("");
  }

  // 16. Source evidence
  lines.push("## Source evidence");
  lines.push("");
  if (sourceEvidence.length > 0) {
    for (const src of sourceEvidence.slice(0, 40)) {
      lines.push(`- \`${src.sourcePath}\` (${src.recordCount} extracted record${src.recordCount === 1 ? "" : "s"})`);
    }
  } else {
    lines.push("- _No design evidence files matched._");
  }
  lines.push("");

  return lines.join("\n");
}

/**
 * Core synchronous static extraction engine shared by extractDesign() and extractDesignDoc().
 * @param {{
 *   projectDir: string,
 *   outPath?: string | null,
 *   overwrite?: boolean,
 *   projectInspection?: Record<string, any> | null,
 *   scanLimits?: Partial<typeof DEFAULT_SCAN_LIMITS> | null,
 * }} params
 */
function extractDesignCore({
  projectDir,
  outPath = null,
  overwrite = false,
  projectInspection = null,
  scanLimits = null,
} = {}) {
  if (typeof projectDir !== "string" || projectDir.trim().length === 0) {
    throw badArgs("extract requires --project PATH");
  }

  const absProject = resolveProjectRoot(projectDir);
  if (!fs.existsSync(absProject)) {
    throw badArgs(`Project directory does not exist: ${projectDir}`, { projectDir });
  }
  if (!fs.statSync(absProject).isDirectory()) {
    throw badArgs(`Project path is not a directory: ${projectDir}`, { projectDir });
  }

  const runtimePaths = getRuntimePaths(absProject);
  const defaultDesignDocPath = path.join(runtimePaths.root, "extracted-design", "DESIGN.md");
  const artifactPath = path.join(runtimePaths.artifacts, "extracted-design.json");

  let targetDesignDocPath = defaultDesignDocPath;
  if (outPath !== null && outPath !== undefined) {
    if (typeof outPath !== "string" || outPath.trim().length === 0) {
      throw badArgs("--out must be a non-empty file path", { outPath });
    }
    const candidate = path.isAbsolute(outPath) ? path.resolve(outPath) : path.resolve(absProject, outPath);
    targetDesignDocPath = assertWritableProjectPath(absProject, candidate);
    if (fs.existsSync(targetDesignDocPath) && overwrite !== true) {
      throw new FormforgeError(
        `Refusing to overwrite existing file without --overwrite: ${targetDesignDocPath}`,
        "EXISTING_FILE_PROTECTED",
        EXIT_CODES.BLOCKED,
        {
          outPath: targetDesignDocPath,
          overwrite: false,
        },
      );
    }
  } else {
    assertWritableProjectPath(absProject, defaultDesignDocPath);
  }
  assertWritableProjectPath(absProject, artifactPath);

  const scan = scanProjectFiles(absProject, scanLimits);
  const warnings = [];

  if (scan.coverage.truncatedByMaxFiles) {
    warnings.push(`Scan reached maxFiles limit (${scan.coverage.limits.maxFiles}); results may be partial.`);
  }
  if (scan.coverage.truncatedByMaxTotalBytes) {
    warnings.push(`Scan reached maxTotalBytes limit (${scan.coverage.limits.maxTotalBytes} bytes); results may be partial.`);
  }

  let packageJsonData = null;
  if (scan.packageJsonFile) {
    try {
      packageJsonData = JSON.parse(scan.packageJsonFile.content);
    } catch {
      warnings.push("Failed to parse package.json statically; continuing without package metadata.");
    }
  }

  // Track all raw CSS custom properties & SCSS variables for resolution and conflict detection
  /** @type {Array<{ property: string, value: string, sourcePath: string, line: number | null, scope: string, method: string, isThemeBlock?: boolean }>} */
  const allTokenDefs = [];
  /** @type {Map<string, string>} */
  const baseVarMap = new Map();

  // Collected structured records
  const paletteCounts = new Map();
  const semanticColorTokens = [];
  const themeOverrides = [];
  const themeSelectorMap = new Map();
  const fontFamilies = [];
  const fontFaces = [];
  const typographyMetrics = [];
  const externalFontUrls = new Map();
  const spacingTokens = [];
  const spacingCounts = new Map();
  const radiiRecords = [];
  const borderWidthRecords = [];
  const shadowRecords = [];
  const containerRecords = [];
  const breakpointRecords = [];
  const gridRecords = [];
  const motionDurations = [];
  const keyframeRecords = [];
  const motionImports = [];
  const reducedMotionRecords = [];
  const unresolved = [];
  const sourceRecordCounts = new Map();

  const cssFeatures = {
    hasTailwindV4Import: false,
    hasTailwindV4Theme: false,
    hasTailwindV3Directive: false,
    hasCustomProperties: false,
  };

  function bumpSource(sourcePath) {
    if (!sourcePath) return;
    sourceRecordCounts.set(sourcePath, (sourceRecordCounts.get(sourcePath) || 0) + 1);
  }

  function recordPaletteColor(val, sourcePath, line, scope, method) {
    const normalized = val.trim().toLowerCase();
    const existing = paletteCounts.get(normalized);
    if (existing) {
      existing.count += 1;
    } else {
      paletteCounts.set(normalized, makeRecord({
        property: "color",
        value: normalized,
        sourcePath,
        line,
        scope,
        method,
        status: PROVENANCE_STATUS.OBSERVED,
        count: 1,
      }));
      bumpSource(sourcePath);
    }
  }

  function recordSpacingOccurrence(prop, val, sourcePath, line, scope, method) {
    const normVal = val.replace(/\s+/g, " ").trim();
    const key = `${prop}::${normVal}`;
    const existing = spacingCounts.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      spacingCounts.set(key, makeRecord({
        property: prop,
        value: normVal,
        sourcePath,
        line,
        scope,
        method,
        status: PROVENANCE_STATUS.OBSERVED,
        count: 1,
      }));
      bumpSource(sourcePath);
    }
  }

  function extractExternalFonts(file) {
    let m;
    EXTERNAL_FONT_URL_RE.lastIndex = 0;
    while ((m = EXTERNAL_FONT_URL_RE.exec(file.content)) !== null) {
      const url = m[0];
      if (!externalFontUrls.has(url)) {
        const line = getLineAtOffset(file.lineStarts, m.index);
        externalFontUrls.set(url, makeRecord({
          property: "external-font-url",
          value: url,
          sourcePath: file.rel,
          line,
          scope: "document",
          method: "external-font-url",
          status: PROVENANCE_STATUS.OBSERVED,
        }));
        bumpSource(file.rel);
      }
    }
  }

  function ingestCssResult(file, parsed, isScss) {
    if (parsed.hasTailwindV4Import) cssFeatures.hasTailwindV4Import = true;
    if (parsed.hasTailwindV4Theme) cssFeatures.hasTailwindV4Theme = true;
    if (parsed.hasTailwindV3Directive) cssFeatures.hasTailwindV3Directive = true;

    for (const mq of parsed.mediaQueries) {
      if (/(?:prefers-reduced-motion)/i.test(mq.query)) {
        reducedMotionRecords.push(makeRecord({
          property: "prefers-reduced-motion",
          value: mq.query,
          sourcePath: file.rel,
          line: mq.line,
          scope: mq.query,
          method: "css-at-rule",
          status: PROVENANCE_STATUS.OBSERVED,
        }));
        bumpSource(file.rel);
      }
      if (/(?:min-width|max-width|width\s*[<>]=?)/i.test(mq.query)) {
        breakpointRecords.push(makeRecord({
          property: "@media",
          value: mq.query,
          sourcePath: file.rel,
          line: mq.line,
          scope: mq.query,
          method: "css-at-rule",
          status: PROVENANCE_STATUS.OBSERVED,
        }));
        bumpSource(file.rel);
      }
    }

    for (const sel of parsed.themeSelectors) {
      const key = normalizeScopeKey(sel.selector);
      if (!themeSelectorMap.has(key)) {
        themeSelectorMap.set(key, makeRecord({
          property: "theme-selector",
          value: sel.selector,
          sourcePath: file.rel,
          line: sel.line,
          scope: sel.selector,
          method: "css-selector",
          status: PROVENANCE_STATUS.OBSERVED,
        }));
        bumpSource(file.rel);
      }
    }

    for (const kf of parsed.keyframes) {
      keyframeRecords.push(makeRecord({
        property: "@keyframes",
        value: kf.name,
        sourcePath: file.rel,
        line: kf.line,
        scope: "@keyframes",
        method: "css-at-rule",
        status: PROVENANCE_STATUS.OBSERVED,
      }));
      bumpSource(file.rel);
    }

    for (const ff of parsed.fontFaces) {
      const fam = ff.props["font-family"] || "unknown";
      const weight = ff.props["font-weight"] ? ` weight=${ff.props["font-weight"]}` : "";
      const style = ff.props["font-style"] ? ` style=${ff.props["font-style"]}` : "";
      const src = ff.props.src ? ` src=${ff.props.src.slice(0, 80)}` : "";
      fontFaces.push(makeRecord({
        property: "@font-face",
        value: `${fam}${weight}${style}${src}`,
        sourcePath: file.rel,
        line: ff.line,
        scope: "@font-face",
        method: "css-at-rule",
        status: PROVENANCE_STATUS.OBSERVED,
      }));
      bumpSource(file.rel);
    }

    for (const sv of parsed.scssVariables) {
      allTokenDefs.push({
        property: sv.name,
        value: sv.value,
        sourcePath: file.rel,
        line: sv.line,
        scope: sv.scope,
        method: "scss-variable",
      });
    }

    for (const decl of parsed.declarations) {
      const prop = decl.property;
      const propLower = prop.toLowerCase();
      const val = decl.value;

      if (prop.startsWith("--")) {
        cssFeatures.hasCustomProperties = true;
        const method = decl.isThemeBlock ? "tailwind-v4-theme" : "css-custom-property";
        allTokenDefs.push({
          property: prop,
          value: val,
          sourcePath: file.rel,
          line: decl.line,
          scope: decl.scope,
          method,
          isThemeBlock: decl.isThemeBlock,
        });
        if (!isThemeOverrideScope(decl.scope) && !baseVarMap.has(prop)) {
          baseVarMap.set(prop, val);
        }
        continue;
      }

      if (decl.isFontFace) continue;

      // Color declarations
      if (/^(?:color|background|background-color|border-color|outline-color|fill|stroke|accent-color|caret-color)$/.test(propLower)) {
        const matches = val.match(new RegExp(COLOR_VALUE_RE.source, "gi"));
        if (matches) {
          for (const c of matches) {
            recordPaletteColor(c, file.rel, decl.line, decl.scope, "css-declaration");
          }
        } else if (CSS_NAMED_COLORS.has(val.toLowerCase()) && val.toLowerCase() !== "transparent" && val.toLowerCase() !== "currentcolor") {
          recordPaletteColor(val, file.rel, decl.line, decl.scope, "css-declaration");
        }
      }

      // Typography declarations
      if (propLower === "font-family") {
        fontFamilies.push(makeRecord({
          property: "font-family",
          value: val,
          sourcePath: file.rel,
          line: decl.line,
          scope: decl.scope,
          method: "css-declaration",
          status: PROVENANCE_STATUS.OBSERVED,
        }));
        bumpSource(file.rel);
      } else if (
        propLower === "font-size" ||
        propLower === "font-weight" ||
        propLower === "line-height" ||
        propLower === "letter-spacing"
      ) {
        typographyMetrics.push(makeRecord({
          property: propLower,
          value: val,
          sourcePath: file.rel,
          line: decl.line,
          scope: decl.scope,
          method: "css-declaration",
          status: PROVENANCE_STATUS.OBSERVED,
        }));
        bumpSource(file.rel);
      }

      // Spacing declarations
      if (/^(?:padding|padding-(?:top|right|bottom|left|inline|block)|margin|margin-(?:top|right|bottom|left|inline|block)|gap|row-gap|column-gap)$/.test(propLower)) {
        recordSpacingOccurrence(propLower, val, file.rel, decl.line, decl.scope, "css-declaration");
      }

      // Geometry
      if (/^border(?:-(?:top|bottom)-(?:left|right))?-radius$/.test(propLower)) {
        radiiRecords.push(makeRecord({
          property: propLower,
          value: val,
          sourcePath: file.rel,
          line: decl.line,
          scope: decl.scope,
          method: "css-declaration",
          status: PROVENANCE_STATUS.OBSERVED,
        }));
        bumpSource(file.rel);
      } else if (/^border(?:-(?:top|right|bottom|left))?-width$/.test(propLower)) {
        borderWidthRecords.push(makeRecord({
          property: propLower,
          value: val,
          sourcePath: file.rel,
          line: decl.line,
          scope: decl.scope,
          method: "css-declaration",
          status: PROVENANCE_STATUS.OBSERVED,
        }));
        bumpSource(file.rel);
      } else if (/^border(?:-(?:top|right|bottom|left))?$/.test(propLower)) {
        const bw = val.match(/\b(\d+(?:\.\d+)?(?:px|rem|em))\b/);
        if (bw) {
          borderWidthRecords.push(makeRecord({
            property: propLower,
            value: val,
            sourcePath: file.rel,
            line: decl.line,
            scope: decl.scope,
            method: "css-declaration",
            status: PROVENANCE_STATUS.OBSERVED,
          }));
          bumpSource(file.rel);
        }
      }

      // Shadows & materials
      if (propLower === "box-shadow" || propLower === "text-shadow" || propLower === "backdrop-filter") {
        shadowRecords.push(makeRecord({
          property: propLower,
          value: val,
          sourcePath: file.rel,
          line: decl.line,
          scope: decl.scope,
          method: "css-declaration",
          status: PROVENANCE_STATUS.OBSERVED,
        }));
        bumpSource(file.rel);
      }

      // Layout containers & grids
      if (propLower === "max-width" && /(?:container|wrapper|shell|page|content|main|layout)/i.test(decl.scope)) {
        containerRecords.push(makeRecord({
          property: "max-width",
          value: val,
          sourcePath: file.rel,
          line: decl.line,
          scope: decl.scope,
          method: "css-declaration",
          status: PROVENANCE_STATUS.OBSERVED,
        }));
        bumpSource(file.rel);
      } else if (propLower === "grid-template-columns" || propLower === "grid-template-areas") {
        gridRecords.push(makeRecord({
          property: propLower,
          value: val,
          sourcePath: file.rel,
          line: decl.line,
          scope: decl.scope,
          method: "css-declaration",
          status: PROVENANCE_STATUS.OBSERVED,
        }));
        bumpSource(file.rel);
      }

      // Motion
      if (/^(?:transition|transition-duration|transition-timing-function|animation|animation-duration|animation-timing-function)$/.test(propLower)) {
        motionDurations.push(makeRecord({
          property: propLower,
          value: val,
          sourcePath: file.rel,
          line: decl.line,
          scope: decl.scope,
          method: "css-declaration",
          status: PROVENANCE_STATUS.OBSERVED,
        }));
        bumpSource(file.rel);
      }

      // Color-scheme property
      if (propLower === "color-scheme") {
        const key = `color-scheme:${val.toLowerCase()}`;
        if (!themeSelectorMap.has(key)) {
          themeSelectorMap.set(key, makeRecord({
            property: "color-scheme",
            value: val,
            sourcePath: file.rel,
            line: decl.line,
            scope: decl.scope,
            method: "css-declaration",
            status: PROVENANCE_STATUS.OBSERVED,
          }));
          bumpSource(file.rel);
        }
      }
    }
  }

  // 1. Parse CSS / SCSS / Markup / Script files
  for (const file of scan.textFiles) {
    extractExternalFonts(file);

    if (STYLE_EXTS.has(file.ext)) {
      const isScss = file.ext === ".scss" || file.ext === ".sass";
      const parsed = parseCssBlocks(file.content, file.lineStarts, 0, { isScss });
      ingestCssResult(file, parsed, isScss);
      continue;
    }

    if (MARKUP_EXTS.has(file.ext)) {
      // Extract <style> blocks with exact character offsets
      const styleRe = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
      let m;
      while ((m = styleRe.exec(file.content)) !== null) {
        const innerOffset = m.index + m[0].indexOf(">") + 1;
        const isScss = /lang\s*=\s*["']s[ca]ss["']/i.test(m[0]);
        const parsed = parseCssBlocks(m[1], file.lineStarts, innerOffset, { isScss });
        ingestCssResult(file, parsed, isScss);
      }
    }

    if (SCRIPT_EXTS.has(file.ext) || MARKUP_EXTS.has(file.ext)) {
      const maskedJs = maskCommentsPreserveNewlines(file.content, { allowLineComments: true });
      // Detect motion library imports
      const impRe = /(?:import\s+(?:[\s\S]*?\s+from\s+)?|require\s*\(\s*)['"]([^'"]+)['"]/g;
      let m;
      while ((m = impRe.exec(maskedJs)) !== null) {
        const pkg = m[1];
        if (MOTION_PACKAGES.some((mp) => pkg === mp || pkg.startsWith(`${mp}/`))) {
          motionImports.push(makeRecord({
            property: "motion-library-import",
            value: pkg,
            sourcePath: file.rel,
            line: getLineAtOffset(file.lineStarts, m.index),
            scope: "module",
            method: "js-import-static",
            status: PROVENANCE_STATUS.OBSERVED,
          }));
          bumpSource(file.rel);
        }
      }

      // Detect dynamic style expressions in JS/JSX/TSX (e.g. style={{ color: `${...}` }})
      const dynColorRe = /\b(?:color|backgroundColor|borderColor)\s*:\s*`([^`]*\$\{[^}]+\}[^`]*)`/g;
      while ((m = dynColorRe.exec(maskedJs)) !== null) {
        unresolved.push(makeRecord({
          property: "dynamic-style-expression",
          value: `\`${m[1]}\``,
          sourcePath: file.rel,
          line: getLineAtOffset(file.lineStarts, m.index),
          scope: "component",
          method: "js-static-analysis",
          status: PROVENANCE_STATUS.UNRESOLVED,
        }));
        bumpSource(file.rel);
      }
    }
  }

  // 2. Statically parse tailwind.config.*
  for (const twFile of scan.tailwindConfigs) {
    const tw = parseTailwindConfigStatic(twFile);
    if (tw.darkMode) {
      themeSelectorMap.set(`tailwind-darkMode:${tw.darkMode.value}`, tw.darkMode);
      bumpSource(twFile.rel);
    }
    for (const c of tw.colors) {
      if (c.status === PROVENANCE_STATUS.UNRESOLVED) {
        unresolved.push(c);
      } else {
        semanticColorTokens.push(c);
        if (isConcreteColorValue(c.value)) {
          recordPaletteColor(c.value, c.sourcePath, c.line, c.scope, c.method);
        }
      }
      bumpSource(twFile.rel);
    }
    for (const f of tw.fonts) {
      fontFamilies.push(f);
      bumpSource(twFile.rel);
    }
    for (const s of tw.spacing) {
      spacingTokens.push(s);
      bumpSource(twFile.rel);
    }
    for (const r of tw.radii) {
      radiiRecords.push(r);
      bumpSource(twFile.rel);
    }
    for (const sh of tw.shadows) {
      shadowRecords.push(sh);
      bumpSource(twFile.rel);
    }
    for (const bp of tw.breakpoints) {
      breakpointRecords.push(bp);
      bumpSource(twFile.rel);
    }
  }

  // 3. Statically parse design-token JSON files
  for (const tokFile of scan.tokenJsonFiles) {
    const entries = parseDesignTokenJson(tokFile);
    if (!entries) continue;
    for (const e of entries) {
      const rec = makeRecord({
        property: e.tokenPath,
        value: e.value,
        sourcePath: tokFile.rel,
        line: e.line,
        scope: "tokens.json",
        method: "design-tokens-json",
        status: PROVENANCE_STATUS.OBSERVED,
      });
      if (e.type === "color" || isConcreteColorValue(e.value) || COLOR_TOKEN_NAME_RE.test(e.tokenPath)) {
        semanticColorTokens.push(rec);
        if (isConcreteColorValue(e.value)) {
          recordPaletteColor(e.value, tokFile.rel, e.line, "tokens.json", "design-tokens-json");
        }
      } else if (e.type === "dimension" || SPACING_TOKEN_NAME_RE.test(e.tokenPath)) {
        spacingTokens.push(rec);
      } else if (RADIUS_TOKEN_NAME_RE.test(e.tokenPath)) {
        radiiRecords.push(rec);
      } else if (SHADOW_TOKEN_NAME_RE.test(e.tokenPath)) {
        shadowRecords.push(rec);
      } else if (TYPOGRAPHY_TOKEN_NAME_RE.test(e.tokenPath)) {
        fontFamilies.push(rec);
      } else if (MOTION_TOKEN_NAME_RE.test(e.tokenPath)) {
        motionDurations.push(rec);
      }
      bumpSource(tokFile.rel);
    }
  }

  // 4. Detect conflicting token definitions (same property + same effective scope + different values)
  /** @type {Map<string, Array<typeof allTokenDefs[number]>>} */
  const tokenScopeBuckets = new Map();
  for (const td of allTokenDefs) {
    const bucketKey = `${td.property}@@${normalizeScopeKey(td.scope)}`;
    if (!tokenScopeBuckets.has(bucketKey)) tokenScopeBuckets.set(bucketKey, []);
    tokenScopeBuckets.get(bucketKey).push(td);
  }

  const conflictingKeys = new Set();
  const conflicts = [];
  for (const [bucketKey, defs] of tokenScopeBuckets.entries()) {
    const distinctValues = new Set(defs.map((d) => d.value.replace(/\s+/g, " ").trim()));
    if (distinctValues.size > 1) {
      conflictingKeys.add(bucketKey);
      conflicts.push({
        property: defs[0].property,
        scope: defs[0].scope,
        status: PROVENANCE_STATUS.CONFLICTING,
        occurrences: defs.map((d) => makeRecord({
          property: d.property,
          value: d.value,
          sourcePath: d.sourcePath,
          line: d.line,
          scope: d.scope,
          method: d.method,
          status: PROVENANCE_STATUS.CONFLICTING,
        })),
      });
    }
  }

  // 5. Classify and resolve all CSS custom properties & SCSS variables
  for (const td of allTokenDefs) {
    const bucketKey = `${td.property}@@${normalizeScopeKey(td.scope)}`;
    const isConflicting = conflictingKeys.has(bucketKey);

    let status = isConflicting ? PROVENANCE_STATUS.CONFLICTING : PROVENANCE_STATUS.OBSERVED;
    let resolvedValue = td.value;

    if (/var\(\s*--/.test(td.value)) {
      const res = resolveCssVarValue(td.value, baseVarMap);
      resolvedValue = res.resolved;
      if (res.unresolvedVars.length > 0 || res.circular) {
        status = PROVENANCE_STATUS.UNRESOLVED;
      } else if (!isConflicting && resolvedValue !== td.value) {
        status = PROVENANCE_STATUS.INFERRED;
      }
    }

    if (hasDynamicExpression(td.value) && status !== PROVENANCE_STATUS.CONFLICTING) {
      status = PROVENANCE_STATUS.UNRESOLVED;
    }

    const rec = makeRecord({
      property: td.property,
      value: td.value,
      sourcePath: td.sourcePath,
      line: td.line,
      scope: td.scope,
      method: td.method,
      status,
      resolvedValue: resolvedValue !== td.value ? resolvedValue : undefined,
    });
    bumpSource(td.sourcePath);

    if (status === PROVENANCE_STATUS.UNRESOLVED) {
      unresolved.push(rec);
    }

    if (isThemeOverrideScope(td.scope)) {
      themeOverrides.push(rec);
      continue;
    }

    if (isConcreteColorValue(resolvedValue) || COLOR_TOKEN_NAME_RE.test(td.property)) {
      semanticColorTokens.push(rec);
      if (isConcreteColorValue(resolvedValue)) {
        recordPaletteColor(resolvedValue, td.sourcePath, td.line, td.scope, td.method);
      }
    } else if (RADIUS_TOKEN_NAME_RE.test(td.property)) {
      radiiRecords.push(rec);
    } else if (SHADOW_TOKEN_NAME_RE.test(td.property)) {
      shadowRecords.push(rec);
    } else if (TYPOGRAPHY_TOKEN_NAME_RE.test(td.property)) {
      if (/font(?:-family)?/i.test(td.property)) {
        fontFamilies.push(rec);
      } else {
        typographyMetrics.push(rec);
      }
    } else if (MOTION_TOKEN_NAME_RE.test(td.property)) {
      motionDurations.push(rec);
    } else if (SPACING_TOKEN_NAME_RE.test(td.property)) {
      spacingTokens.push(rec);
    }
  }

  // 6. Existing assets records
  const fontAssetRecords = scan.fontAssets.map((a) => makeRecord({
    property: "font-asset",
    value: a.rel,
    sourcePath: a.rel,
    line: null,
    scope: "asset",
    method: "asset-scan",
    status: PROVENANCE_STATUS.OBSERVED,
  }));
  const imageAssetRecords = scan.imageAssets.map((a) => makeRecord({
    property: "image-asset",
    value: a.rel,
    sourcePath: a.rel,
    line: null,
    scope: "asset",
    method: "asset-scan",
    status: PROVENANCE_STATUS.OBSERVED,
  }));

  // 7. Architecture detection
  const architecture = detectArchitecture({
    packageJsonData,
    textFiles: scan.textFiles,
    tailwindConfigs: scan.tailwindConfigs,
    cssFeatures,
    projectInspection,
  });

  // 8. Sort aggregated lists deterministically
  const observedPalette = [...paletteCounts.values()].sort(
    (a, b) => (b.count || 0) - (a.count || 0) || String(a.value).localeCompare(String(b.value)),
  );
  const recurringSpacing = [...spacingCounts.values()].sort(
    (a, b) => (b.count || 0) - (a.count || 0) || String(a.property).localeCompare(String(b.property)),
  );
  const sourceEvidence = [...sourceRecordCounts.entries()]
    .map(([sourcePath, recordCount]) => ({ sourcePath, recordCount }))
    .sort((a, b) => b.recordCount - a.recordCount || a.sourcePath.localeCompare(b.sourcePath));

  // 9. Evidence-backed preservation recommendations
  const preservationRecommendations = [];
  if (scan.existingDesignMd) {
    preservationRecommendations.push(
      `Existing \`${scan.existingDesignMd.rel}\` detected; review and reconcile any updates rather than replacing it blindly.`,
    );
  }
  if (semanticColorTokens.length > 0) {
    preservationRecommendations.push(
      `Preserve the existing semantic token layer (${semanticColorTokens.length} color token declaration${semanticColorTokens.length === 1 ? "" : "s"}) and extend via matching naming conventions.`,
    );
  }
  if (themeOverrides.length > 0 || themeSelectorMap.size > 0) {
    preservationRecommendations.push(
      `Maintain theme parity across detected theme mechanisms (${themeSelectorMap.size} selector${themeSelectorMap.size === 1 ? "" : "s"}, ${themeOverrides.length} override${themeOverrides.length === 1 ? "" : "s"}).`,
    );
  }
  if (fontFaces.length > 0 || fontAssetRecords.length > 0 || externalFontUrls.size > 0) {
    preservationRecommendations.push(
      "Preserve established font loading and font-family declarations to avoid visual regression.",
    );
  }
  if (reducedMotionRecords.length > 0) {
    preservationRecommendations.push(
      "Preserve existing `prefers-reduced-motion` accessibility rules when adding or modifying transitions.",
    );
  } else if (motionDurations.length > 0 || keyframeRecords.length > 0) {
    preservationRecommendations.push(
      "Motion declarations were observed without `@media (prefers-reduced-motion: reduce)`; add reduced-motion safeguards in new UI work.",
    );
  }
  if (conflicts.length > 0) {
    preservationRecommendations.push(
      `Resolve ${conflicts.length} conflicting token definition${conflicts.length === 1 ? "" : "s"} before introducing new component styles.`,
    );
  }

  const projectIdentity = {
    name: typeof packageJsonData?.name === "string" && packageJsonData.name.trim()
      ? packageJsonData.name.trim()
      : path.basename(absProject),
    version: typeof packageJsonData?.version === "string" ? packageJsonData.version : null,
    projectRoot: absProject,
  };

  const extractionPayload = {
    schemaVersion: "1.1.0",
    projectRoot: absProject,
    designDocPath: targetDesignDocPath,
    artifactPath,
    overwritten: Boolean(outPath && overwrite),
    projectIdentity,
    architecture,
    colors: {
      observedPalette,
      semanticTokens: semanticColorTokens,
    },
    typography: {
      fontFamilies,
      fontFaces,
      scaleAndMetrics: typographyMetrics,
      externalFontUrls: [...externalFontUrls.values()],
      fontAssets: fontAssetRecords,
    },
    spacing: {
      tokens: spacingTokens,
      recurringValues: recurringSpacing,
    },
    geometry: {
      radii: radiiRecords,
      borderWidths: borderWidthRecords,
    },
    shadows: shadowRecords,
    layout: {
      containers: containerRecords,
      breakpoints: breakpointRecords,
      gridConventions: gridRecords,
    },
    components: scan.componentPaths,
    motion: {
      durationsAndEasings: motionDurations,
      keyframes: keyframeRecords,
      libraryImports: motionImports,
      reducedMotion: reducedMotionRecords,
    },
    themes: {
      selectors: [...themeSelectorMap.values()],
      overrides: themeOverrides,
    },
    existingAssets: {
      existingDesignMd: scan.existingDesignMd ? scan.existingDesignMd.rel : null,
      fonts: fontAssetRecords,
      images: imageAssetRecords,
      tailwindConfigs: scan.tailwindConfigs.map((f) => f.rel),
      tokenJsonFiles: scan.tokenJsonFiles.map((f) => f.rel),
    },
    preservationRecommendations,
    conflicts,
    unresolved,
    inspectionCoverage: scan.coverage,
    sourceEvidence,
    warnings,
    counts: {
      scannedFiles: scan.coverage.scannedFiles,
      semanticColorTokens: semanticColorTokens.length,
      observedPaletteColors: observedPalette.length,
      fontFamilies: fontFamilies.length,
      fontFaces: fontFaces.length,
      spacingTokens: spacingTokens.length,
      radii: radiiRecords.length,
      shadows: shadowRecords.length,
      breakpoints: breakpointRecords.length,
      components: scan.componentPaths.length,
      keyframes: keyframeRecords.length,
      themeOverrides: themeOverrides.length,
      conflicts: conflicts.length,
      unresolved: unresolved.length,
    },
  };

  const markdown = renderDesignMarkdown(extractionPayload);

  // Atomically write DESIGN.md and structured JSON inventory inside project boundary
  writeAtomic(targetDesignDocPath, markdown, { projectDir: absProject });
  writeJsonAtomic(artifactPath, extractionPayload, { projectDir: absProject });

  return {
    ...extractionPayload,
    markdown,
  };
}

/**
 * Extract design system tokens, conventions, and provenance from an existing project.
 * @param {{
 *   projectDir: string,
 *   outPath?: string | null,
 *   overwrite?: boolean,
 *   projectInspection?: Record<string, any> | null,
 *   scanLimits?: Partial<typeof DEFAULT_SCAN_LIMITS> | null,
 * }} [options]
 */
export async function extractDesign({
  projectDir,
  outPath = null,
  overwrite = false,
  projectInspection = null,
  scanLimits = null,
} = {}) {
  return extractDesignCore({
    projectDir,
    outPath,
    overwrite,
    projectInspection,
    scanLimits,
  });
}

/**
 * Backward-compatible synchronous wrapper for legacy v5 `formforge.mjs extract-design`.
 * Defaults output to `<project>/.formforge/extracted-design/DESIGN.md` to protect
 * any existing user-authored `<project>/DESIGN.md`.
 * @param {{ projectRoot: string, outPath?: string | null, overwrite?: boolean }} [options]
 */
export function extractDesignDoc({ projectRoot, outPath = null, overwrite = false } = {}) {
  if (!projectRoot) {
    throw badArgs("extract-design requires --project PATH");
  }
  const result = extractDesignCore({
    projectDir: projectRoot,
    outPath,
    overwrite,
  });

  return {
    ok: true,
    projectRoot: result.projectRoot,
    outPath: result.designDocPath,
    designDocPath: result.designDocPath,
    artifactPath: result.artifactPath,
    stack: result.architecture.frameworks[0] || result.architecture.stylingSystems[0] || "unknown",
    fileCount: result.inspectionCoverage.scannedFiles,
    tokenCount: result.counts.semanticColorTokens + result.counts.spacingTokens,
    colors: result.colors.observedPalette.slice(0, 16).map((c) => ({
      hex: c.value,
      count: c.count || 1,
    })),
    fontFamilies: result.typography.fontFamilies.map((f) => f.value),
    radii: result.geometry.radii.map((r) => r.value),
    components: result.components,
  };
}

/**
 * Compact summary projector when Envelope v1.1.0 offloads large extract payloads.
 * @param {Record<string, any>} data
 */
function projectExtractSummary(data) {
  return {
    summary: true,
    command: "extract",
    projectRoot: data.projectRoot,
    designDocPath: data.designDocPath,
    artifactPath: data.artifactPath,
    existingDesignMd: data.existingAssets?.existingDesignMd ?? null,
    architecture: data.architecture,
    counts: data.counts,
    inspectionCoverage: data.inspectionCoverage,
    preservationRecommendations: data.preservationRecommendations,
  };
}

/**
 * CLI entry point for `ff extract`.
 * Options: --project (required), --out (optional), --overwrite (boolean, default false), --json (boolean, default true).
 * @param {string[]} argv
 * @returns {Promise<{ envelope: Record<string, any>, exitCode: number }>}
 */
export async function runExtractCommand(argv = []) {
  const timer = createTimer();
  try {
    const parsed = parseArgs(argv, {
      options: {
        project: { type: "string", required: true },
        out: { type: "string" },
        overwrite: { type: "boolean", default: false },
        json: { type: "boolean", default: true },
      },
      positionals: { min: 0, max: 0 },
    });

    const result = await extractDesign({
      projectDir: /** @type {string} */ (parsed.options.project),
      outPath: typeof parsed.options.out === "string" ? parsed.options.out : null,
      overwrite: Boolean(parsed.options.overwrite),
    });

    // Exclude full markdown string from envelope JSON payload (already written to designDocPath)
    const { markdown: _markdown, ...envelopeData } = result;

    const envelope = await buildEnvelope({
      command: "extract",
      ok: true,
      exitCode: EXIT_CODES.OK,
      durationMs: timer.elapsedMs(),
      data: envelopeData,
      warnings: result.warnings,
      projectDir: result.projectRoot,
      summaryProjector: projectExtractSummary,
    });

    return { envelope, exitCode: EXIT_CODES.OK };
  } catch (err) {
    if (err instanceof ArgParseError) {
      const envelope = buildErrorEnvelope({
        command: "extract",
        code: err.code || "BAD_ARGS",
        message: err.message,
        exitCode: EXIT_CODES.BAD_ARGS,
        durationMs: timer.elapsedMs(),
        details: err.details || {},
      });
      return { envelope, exitCode: EXIT_CODES.BAD_ARGS };
    }
    if (err instanceof FormforgeError) {
      const envelope = buildErrorEnvelope({
        command: "extract",
        code: err.code,
        message: err.message,
        exitCode: err.exitCode,
        durationMs: timer.elapsedMs(),
        details: err.details || {},
      });
      return { envelope, exitCode: err.exitCode };
    }
    const envelope = buildErrorEnvelope({
      command: "extract",
      code: "INTERNAL_ERROR",
      message: err instanceof Error ? err.message : String(err),
      exitCode: EXIT_CODES.INTERNAL_ERROR,
      durationMs: timer.elapsedMs(),
      details: {},
    });
    return { envelope, exitCode: EXIT_CODES.INTERNAL_ERROR };
  }
}
