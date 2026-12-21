/**
 * Read-only static project inspector for Formforge v6.0.0-alpha.2.
 *
 * - Zero third-party runtime dependencies (Node.js >=18.18.0 built-ins + lib/core/* only).
 * - NEVER executes project scripts, config files, or child processes.
 * - Treats all project files strictly as read-only static data.
 * - Bounded by DEFAULT_SCAN_LIMITS with explicit truncation reporting.
 */
import fs from "node:fs";
import path from "node:path";
import { isPathInside, resolveProjectRoot } from "../core/paths.mjs";

export const DEFAULT_SCAN_LIMITS = Object.freeze({
  maxFiles: 500,
  maxDepth: 8,
  maxBytesPerFile: 262144,
  maxTotalBytes: 8388608,
  maxComponents: 100,
});

export const EXCLUDED_DIRS = Object.freeze([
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

const EXCLUDED_DIR_SET = new Set(EXCLUDED_DIRS);

const TEXT_EXTENSIONS = new Set([
  ".html",
  ".htm",
  ".css",
  ".scss",
  ".sass",
  ".less",
  ".js",
  ".mjs",
  ".cjs",
  ".jsx",
  ".ts",
  ".mts",
  ".cts",
  ".tsx",
  ".vue",
  ".svelte",
  ".astro",
  ".json",
  ".yaml",
  ".yml",
  ".md",
  ".mdx",
]);

const COMPONENT_EXTENSIONS = new Set([".jsx", ".tsx", ".vue", ".svelte", ".astro"]);

const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".ico", ".bmp"]);
const VIDEO_EXTENSIONS = new Set([".mp4", ".webm", ".mov", ".ogg"]);
const FONT_EXTENSIONS = new Set([".woff2", ".woff", ".ttf", ".otf", ".eot"]);

const COMPONENT_DIR_SEGMENTS = new Set([
  "components",
  "component",
  "ui",
  "primitives",
  "widgets",
  "sections",
  "layouts",
  "blocks",
  "shared",
]);

const HEADLESS_OR_UI_IMPORT_PATTERNS = [
  /^@radix-ui\/react-[a-z0-9-]+/,
  /^radix-ui(?:\/|$)/,
  /^@base-ui-components\/react(?:\/|$)/,
  /^@base-ui\/react(?:\/|$)/,
  /^reka-ui(?:\/|$)/,
  /^radix-vue(?:\/|$)/,
  /^@ark-ui\/(?:react|vue|solid|svelte)(?:\/|$)/,
  /^@headlessui\/(?:react|vue)(?:\/|$)/,
  /^@mui\/(?:material|joy|base)(?:\/|$)/,
  /^@chakra-ui\/react(?:\/|$)/,
  /^@mantine\/core(?:\/|$)/,
  /^antd(?:\/|$)/,
  /^class-variance-authority$/,
];

/**
 * Normalize a relative path to POSIX forward slashes.
 * @param {string} relPath
 * @returns {string}
 */
function toPosix(relPath) {
  return relPath.split(path.sep).join("/");
}

/**
 * Merge user scan limit overrides with DEFAULT_SCAN_LIMITS.
 * @param {Partial<typeof DEFAULT_SCAN_LIMITS>} [options]
 */
function normalizeLimits(options = {}) {
  const result = { ...DEFAULT_SCAN_LIMITS };
  if (options && typeof options === "object") {
    for (const key of Object.keys(DEFAULT_SCAN_LIMITS)) {
      const val = options[key];
      if (typeof val === "number" && Number.isFinite(val) && val > 0) {
        result[key] = Math.floor(val);
      }
    }
  }
  return result;
}

/**
 * Safely parse JSON text, returning { ok, value, error }.
 * @param {string} raw
 */
function safeParseJson(raw) {
  try {
    return { ok: true, value: JSON.parse(raw), error: null };
  } catch (err) {
    return { ok: false, value: null, error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Extract package glob patterns from pnpm-workspace.yaml using safe line-based parsing.
 * @param {string} content
 * @returns {string[]}
 */
function parsePnpmWorkspacePatterns(content) {
  const patterns = [];
  const lines = content.split(/\r?\n/);
  let inPackages = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    if (/^packages\s*:\s*$/.test(trimmed)) {
      inPackages = true;
      continue;
    }
    if (inPackages) {
      if (/^[a-zA-Z0-9_-]+\s*:/.test(trimmed) && !trimmed.startsWith("-")) {
        inPackages = false;
        continue;
      }
      const m = trimmed.match(/^-\s*["']?([^"'#]+?)["']?\s*(?:#.*)?$/);
      if (m && m[1]) {
        patterns.push(m[1].trim());
      }
    }
  }
  return patterns;
}

/**
 * Add or update a detected item in a Map keyed by id.
 * @param {Map<string, { id: string, version: string | null, evidence: Set<string> }>} map
 * @param {string} id
 * @param {string} evidence
 * @param {string | null} [version]
 */
function recordDetection(map, id, evidence, version = null) {
  let entry = map.get(id);
  if (!entry) {
    entry = { id, version: version || null, evidence: new Set() };
    map.set(id, entry);
  }
  if (!entry.version && version) {
    entry.version = version;
  }
  if (evidence) {
    entry.evidence.add(evidence);
  }
}

/**
 * Convert a detection Map to a deterministic sorted array.
 * @param {Map<string, { id: string, version: string | null, evidence: Set<string> }>} map
 */
function serializeDetections(map) {
  return [...map.values()]
    .map((entry) => ({
      id: entry.id,
      version: entry.version,
      evidence: [...entry.evidence].sort(),
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * Infer a major version integer from a semver range string (e.g. "^4.1.0" -> 4).
 * @param {unknown} versionSpec
 * @returns {number | null}
 */
function parseMajorVersion(versionSpec) {
  if (typeof versionSpec !== "string") return null;
  const m = versionSpec.match(/(\d+)(?:\.\d+)?/);
  return m ? Number.parseInt(m[1], 10) : null;
}

/**
 * Inspect dependencies from a package.json object and record detections.
 * @param {Record<string, any>} pkg
 * @param {string} sourceLabel
 * @param {{
 *   frameworks: Map<string, any>,
 *   buildTools: Map<string, any>,
 *   stylingSystems: Map<string, any>,
 *   componentLibraries: Map<string, any>,
 *   iconLibraries: Map<string, any>,
 *   animationLibraries: Map<string, any>,
 *   fonts: Set<string>,
 * }} state
 */
function analyzePackageJson(pkg, sourceLabel, state) {
  const deps = {
    ...(pkg.dependencies && typeof pkg.dependencies === "object" ? pkg.dependencies : {}),
    ...(pkg.devDependencies && typeof pkg.devDependencies === "object" ? pkg.devDependencies : {}),
    ...(pkg.peerDependencies && typeof pkg.peerDependencies === "object" ? pkg.peerDependencies : {}),
  };

  for (const [depName, rawVersion] of Object.entries(deps)) {
    const version = typeof rawVersion === "string" ? rawVersion : null;
    const ev = `${sourceLabel}:${depName}`;

    // Frameworks (strictly UI frameworks, NOT build tools)
    if (depName === "next") {
      recordDetection(state.frameworks, "nextjs", ev, version);
    } else if (depName === "react" || depName === "react-dom") {
      recordDetection(state.frameworks, "react", ev, version);
    } else if (depName === "nuxt" || depName === "nuxt3") {
      recordDetection(state.frameworks, "nuxt", ev, version);
    } else if (depName === "vue") {
      recordDetection(state.frameworks, "vue", ev, version);
    } else if (depName === "@sveltejs/kit") {
      recordDetection(state.frameworks, "sveltekit", ev, version);
    } else if (depName === "svelte") {
      recordDetection(state.frameworks, "svelte", ev, version);
    } else if (depName === "astro") {
      recordDetection(state.frameworks, "astro", ev, version);
    } else if (depName === "solid-js") {
      recordDetection(state.frameworks, "solid", ev, version);
    } else if (depName === "@angular/core") {
      recordDetection(state.frameworks, "angular", ev, version);
    }

    // Build tooling (explicitly separated from UI frameworks)
    if (depName === "vite") {
      recordDetection(state.buildTools, "vite", ev, version);
    } else if (depName === "webpack") {
      recordDetection(state.buildTools, "webpack", ev, version);
    } else if (depName === "parcel") {
      recordDetection(state.buildTools, "parcel", ev, version);
    } else if (depName === "esbuild") {
      recordDetection(state.buildTools, "esbuild", ev, version);
    } else if (depName === "rollup") {
      recordDetection(state.buildTools, "rollup", ev, version);
    } else if (depName === "@rspack/core" || depName === "rspack") {
      recordDetection(state.buildTools, "rspack", ev, version);
    }

    // Styling systems
    if (depName === "tailwindcss") {
      const major = parseMajorVersion(version);
      if (major !== null && major >= 4) {
        recordDetection(state.stylingSystems, "tailwind-v4", ev, version);
      } else {
        recordDetection(state.stylingSystems, "tailwind", ev, version);
      }
    } else if (
      depName === "@tailwindcss/vite" ||
      depName === "@tailwindcss/postcss" ||
      depName === "@tailwindcss/cli"
    ) {
      recordDetection(state.stylingSystems, "tailwind-v4", ev, version);
    } else if (depName === "sass" || depName === "node-sass" || depName === "sass-embedded") {
      recordDetection(state.stylingSystems, "sass", ev, version);
    } else if (depName === "styled-components") {
      recordDetection(state.stylingSystems, "styled-components", ev, version);
    } else if (depName === "@emotion/react" || depName === "@emotion/styled") {
      recordDetection(state.stylingSystems, "emotion", ev, version);
    }

    // Component libraries
    if (depName === "@base-ui-components/react" || depName === "@base-ui/react") {
      recordDetection(state.componentLibraries, "base-ui", ev, version);
    } else if (depName.startsWith("@radix-ui/react-") || depName === "radix-ui") {
      recordDetection(state.componentLibraries, "radix-ui", ev, version);
    } else if (depName === "reka-ui" || depName === "radix-vue") {
      recordDetection(state.componentLibraries, "reka-ui", ev, version);
    } else if (depName.startsWith("@ark-ui/")) {
      recordDetection(state.componentLibraries, "ark-ui", ev, version);
    } else if (depName.startsWith("@headlessui/")) {
      recordDetection(state.componentLibraries, "headless-ui", ev, version);
    } else if (depName === "@mui/material" || depName === "@mui/joy" || depName === "@material-ui/core") {
      recordDetection(state.componentLibraries, "mui", ev, version);
    } else if (depName === "@chakra-ui/react") {
      recordDetection(state.componentLibraries, "chakra-ui", ev, version);
    } else if (depName === "@mantine/core") {
      recordDetection(state.componentLibraries, "mantine", ev, version);
    } else if (depName === "antd") {
      recordDetection(state.componentLibraries, "antd", ev, version);
    }

    // Icon libraries
    if (
      depName === "lucide-react" ||
      depName === "lucide-vue-next" ||
      depName === "lucide-svelte" ||
      depName === "lucide"
    ) {
      recordDetection(state.iconLibraries, "lucide", ev, version);
    } else if (depName.startsWith("@heroicons/")) {
      recordDetection(state.iconLibraries, "heroicons", ev, version);
    } else if (depName.startsWith("@phosphor-icons/") || depName === "phosphor-react") {
      recordDetection(state.iconLibraries, "phosphor-icons", ev, version);
    } else if (depName.startsWith("@tabler/icons")) {
      recordDetection(state.iconLibraries, "tabler-icons", ev, version);
    } else if (depName === "react-icons") {
      recordDetection(state.iconLibraries, "react-icons", ev, version);
    } else if (depName === "@radix-ui/react-icons") {
      recordDetection(state.iconLibraries, "radix-icons", ev, version);
    } else if (depName.startsWith("@iconify/") || depName === "iconify") {
      recordDetection(state.iconLibraries, "iconify", ev, version);
    } else if (depName.startsWith("@fortawesome/") || depName === "font-awesome") {
      recordDetection(state.iconLibraries, "fontawesome", ev, version);
    }

    // Animation libraries
    if (depName === "framer-motion") {
      recordDetection(state.animationLibraries, "framer-motion", ev, version);
    } else if (depName === "motion") {
      recordDetection(state.animationLibraries, "motion", ev, version);
    } else if (depName === "gsap") {
      recordDetection(state.animationLibraries, "gsap", ev, version);
    } else if (depName === "animejs") {
      recordDetection(state.animationLibraries, "animejs", ev, version);
    } else if (depName === "lenis" || depName === "@studio-freight/lenis") {
      recordDetection(state.animationLibraries, "lenis", ev, version);
    } else if (depName === "lottie-web" || depName === "lottie-react") {
      recordDetection(state.animationLibraries, "lottie", ev, version);
    } else if (depName === "@react-spring/web" || depName === "react-spring") {
      recordDetection(state.animationLibraries, "react-spring", ev, version);
    } else if (depName === "@formkit/auto-animate") {
      recordDetection(state.animationLibraries, "auto-animate", ev, version);
    } else if (depName === "three" || depName === "@react-three/fiber") {
      recordDetection(state.animationLibraries, "threejs", ev, version);
    }

    // Font packages
    if (depName.startsWith("@fontsource/") || depName.startsWith("@fontsource-variable/")) {
      const fontName = depName.split("/")[1];
      if (fontName) state.fonts.add(`fontsource:${fontName}`);
    }
  }
}

/**
 * Extract exported symbol names from JS/TS/JSX/TSX/Vue/Svelte/Astro source text.
 * @param {string} content
 * @param {string} ext
 * @param {string} fallbackName
 * @returns {string[]}
 */
function extractExports(content, ext, fallbackName) {
  const exportsSet = new Set();

  if (ext === ".vue" || ext === ".svelte" || ext === ".astro") {
    exportsSet.add(fallbackName);
  }

  // export default function Foo / export function Foo
  const fnMatches = content.matchAll(/\bexport\s+(?:default\s+)?(?:async\s+)?function\s+([A-Z][A-Za-z0-9_]*)\b/g);
  for (const m of fnMatches) {
    exportsSet.add(m[1]);
  }

  // export const Foo = / export class Foo
  const constMatches = content.matchAll(/\bexport\s+(?:const|let|var|class)\s+([A-Z][A-Za-z0-9_]*)\b/g);
  for (const m of constMatches) {
    exportsSet.add(m[1]);
  }

  // export { Foo, Bar as Baz }
  const namedBlocks = content.matchAll(/\bexport\s*\{([^}]+)\}/g);
  for (const m of namedBlocks) {
    const items = m[1].split(",");
    for (const rawItem of items) {
      const parts = rawItem.trim().split(/\s+as\s+/);
      const exportedName = (parts[1] || parts[0] || "").trim();
      if (/^[A-Z][A-Za-z0-9_]*$/.test(exportedName)) {
        exportsSet.add(exportedName);
      }
    }
  }

  // export default Foo
  const defaultId = content.match(/\bexport\s+default\s+([A-Z][A-Za-z0-9_]*)\b/);
  if (defaultId && defaultId[1]) {
    exportsSet.add(defaultId[1]);
  }

  if (exportsSet.size === 0 && /^[A-Z]/.test(fallbackName)) {
    exportsSet.add(fallbackName);
  }

  return [...exportsSet].sort();
}

/**
 * Extract headless/UI primitive package imports from component source text.
 * @param {string} content
 * @returns {string[]}
 */
function extractPrimitiveDeps(content) {
  const deps = new Set();
  const importMatches = content.matchAll(/(?:from\s+["']([^"']+)["']|require\(\s*["']([^"']+)["']\s*\))/g);
  for (const m of importMatches) {
    const spec = m[1] || m[2];
    if (!spec || spec.startsWith(".") || spec.startsWith("/") || spec.startsWith("@/")) continue;
    if (HEADLESS_OR_UI_IMPORT_PATTERNS.some((re) => re.test(spec))) {
      deps.add(spec);
    }
  }
  return [...deps].sort();
}

/**
 * Infer a compact component category from its name and relative path.
 * @param {string} name
 * @param {string} relPath
 * @returns {string}
 */
function inferComponentCategory(name, relPath) {
  const combined = `${name} ${relPath}`.toLowerCase();
  if (/(?:^|\/)ui\/|primitive/.test(combined)) return "ui-primitive";
  if (/nav|header|footer|sidebar|menu|breadcrumb|tabs|pagination/.test(combined)) return "navigation";
  if (/modal|dialog|drawer|sheet|popover|tooltip|dropdown|toast|alert-dialog/.test(combined)) return "overlay";
  if (/form|input|select|checkbox|radio|switch|slider|datepicker|combobox|textarea|field/.test(combined)) return "form";
  if (/table|grid|chart|list|card|badge|avatar|stat|metric|kpi|timeline/.test(combined)) return "data-display";
  if (/layout|shell|container|wrapper|frame|grid/.test(combined)) return "layout";
  if (/hero|section|pricing|cta|testimonial|faq|feature|banner/.test(combined)) return "section";
  if (/button|icon|link|toggle|spinner|skeleton|progress|alert/.test(combined)) return "ui-primitive";
  if (/page|view|screen/.test(combined)) return "page";
  return "component";
}

/**
 * Infer framework for an individual component file.
 * @param {string} ext
 * @param {string} content
 * @param {Set<string>} projectFrameworkIds
 * @returns {string}
 */
function inferComponentFramework(ext, content, projectFrameworkIds) {
  if (ext === ".vue") return "vue";
  if (ext === ".svelte") return "svelte";
  if (ext === ".astro") return "astro";
  if (ext === ".jsx" || ext === ".tsx") {
    if (projectFrameworkIds.has("solid") && /from\s+["']solid-js["']/.test(content)) return "solid";
    return "react";
  }
  if (/@Component\s*\(/.test(content) && /@angular\/core/.test(content)) return "angular";
  if (projectFrameworkIds.has("react") || projectFrameworkIds.has("nextjs")) return "react";
  return "unknown";
}

/**
 * Determine whether a file path is likely a reusable UI component.
 * @param {string} relPathPosix
 * @param {string} ext
 * @param {string} content
 * @returns {boolean}
 */
function isComponentFile(relPathPosix, ext, content) {
  const base = path.posix.basename(relPathPosix, ext);
  if (/\.(?:test|spec|stories|story|d)$/i.test(base)) return false;
  if (base === "index" && (ext === ".ts" || ext === ".js")) return false;

  const segments = relPathPosix.split("/").slice(0, -1).map((s) => s.toLowerCase());
  const inComponentDir = segments.some((seg) => COMPONENT_DIR_SEGMENTS.has(seg));

  if (COMPONENT_EXTENSIONS.has(ext)) {
    if (inComponentDir) return true;
    if (/^[A-Z][A-Za-z0-9_-]*$/.test(base)) return true;
    if (ext === ".vue" || ext === ".svelte") return true;
  }

  if ((ext === ".ts" || ext === ".js") && inComponentDir && /^[A-Z]/.test(base)) {
    if (/export\s+(?:default\s+)?(?:function|const|class)\s+[A-Z]/.test(content)) {
      return true;
    }
  }

  return false;
}

/**
 * Extract font hints from HTML/CSS/JS source text.
 * @param {string} content
 * @param {string} ext
 * @param {Set<string>} fontsSet
 */
function extractFontsFromContent(content, ext, fontsSet) {
  // Google Fonts URLs
  const gfMatches = content.matchAll(/fonts\.googleapis\.com\/css2?\?[^"'\s)]+/gi);
  for (const m of gfMatches) {
    const familyParams = m[0].matchAll(/family=([^&"'\s)]+)/gi);
    for (const fm of familyParams) {
      const cleaned = decodeURIComponent(fm[1].split(":")[0].replace(/\+/g, " ")).trim();
      if (cleaned) fontsSet.add(`google-fonts:${cleaned}`);
    }
  }

  // next/font imports
  const nextFontMatch = content.match(/from\s+["']next\/font\/(google|local)["']/);
  if (nextFontMatch) {
    const imported = content.match(/import\s*\{([^}]+)\}\s*from\s*["']next\/font\/google["']/);
    if (imported) {
      for (const item of imported[1].split(",")) {
        const name = item.trim().split(/\s+as\s+/)[0]?.trim();
        if (name) fontsSet.add(`next-font:${name.replace(/_/g, " ")}`);
      }
    } else {
      fontsSet.add(`next-font:${nextFontMatch[1]}`);
    }
  }

  // CSS @font-face font-family
  if (ext === ".css" || ext === ".scss" || ext === ".sass" || ext === ".html") {
    const ffBlocks = content.matchAll(/@font-face\s*\{[^}]*font-family\s*:\s*["']?([^;"'\n}]+)/gi);
    for (const m of ffBlocks) {
      const fam = m[1].trim();
      if (fam) fontsSet.add(`font-face:${fam}`);
    }
  }
}

/**
 * Determine if a file is a design-system or token artifact.
 * @param {string} relPathPosix
 * @param {string} content
 * @returns {{ kind: string, cssVarCount: number, isDtcg: boolean } | null}
 */
function classifyDesignSystemFile(relPathPosix, content) {
  const lower = relPathPosix.toLowerCase();
  const base = path.posix.basename(lower);

  if (base === "design.md") {
    return { kind: "design-doc", cssVarCount: 0, isDtcg: false };
  }
  if (base === "components.json") {
    return { kind: "component-registry-config", cssVarCount: 0, isDtcg: false };
  }
  if (/^tailwind\.config\.(?:js|cjs|mjs|ts)$/.test(base)) {
    return { kind: "tailwind-config", cssVarCount: 0, isDtcg: false };
  }
  if (/(?:^|\/)(?:design-)?tokens(?:\.[a-z0-9_-]+)?\.json$/.test(lower) || /\.tokens\.json$/.test(lower)) {
    const isDtcg = /"\$value"\s*:/.test(content) || /"\$type"\s*:/.test(content);
    return { kind: isDtcg ? "dtcg-tokens" : "token-json", cssVarCount: 0, isDtcg };
  }
  if (/(?:^|\/)(?:tokens|theme|variables|design-tokens)\.(?:css|scss|sass|ts|js|mjs)$/.test(lower)) {
    const cssVars = content.match(/--[a-zA-Z0-9_-]+\s*:/g);
    return { kind: "token-stylesheet", cssVarCount: cssVars ? cssVars.length : 0, isDtcg: false };
  }
  if (lower.endsWith(".css") || lower.endsWith(".scss")) {
    const hasRootOrTheme = /:root\b|@theme\b|\[data-theme/.test(content);
    const cssVars = content.match(/--[a-zA-Z0-9_-]+\s*:/g);
    const count = cssVars ? cssVars.length : 0;
    if (hasRootOrTheme && count >= 3) {
      return { kind: "css-custom-properties", cssVarCount: count, isDtcg: false };
    }
  }
  return null;
}

/**
 * Inspect candidate app directories in a workspace/monorepo without arbitrarily selecting one.
 * @param {string} rootDir
 * @param {string[]} patterns
 */
function discoverCandidateApps(rootDir, patterns) {
  const candidateDirs = new Map();
  const searchRoots = new Set();

  for (const pat of patterns) {
    if (typeof pat !== "string") continue;
    const cleaned = pat.replace(/\/\*+$/, "").replace(/^\.\//, "").replace(/\/$/, "");
    if (!cleaned || cleaned.includes("*")) continue;
    searchRoots.add(cleaned);
  }

  // Also check conventional monorepo app directories if workspace patterns exist
  if (patterns.length > 0) {
    for (const conventional of ["apps", "packages", "sites", "web"]) {
      searchRoots.add(conventional);
    }
  }

  for (const baseRel of searchRoots) {
    const baseAbs = path.join(rootDir, baseRel);
    let insideBase = false;
    try {
      insideBase = isPathInside(rootDir, baseAbs, { resolveSymlinks: true });
    } catch {
      continue;
    }
    if (!insideBase) continue;
    let stat;
    try {
      stat = fs.lstatSync(baseAbs);
    } catch {
      continue;
    }
    if (!stat.isDirectory() || stat.isSymbolicLink()) continue;

    let entries;
    try {
      entries = fs.readdirSync(baseAbs, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (entry.isSymbolicLink() || !entry.isDirectory()) continue;
      if (EXCLUDED_DIR_SET.has(entry.name)) continue;
      try {
        if (!isPathInside(rootDir, path.join(baseAbs, entry.name), { resolveSymlinks: true })) continue;
      } catch {
        continue;
      }

      const appAbs = path.join(baseAbs, entry.name);
      const appRel = toPosix(path.join(baseRel, entry.name));
      const pkgPath = path.join(appAbs, "package.json");
      const htmlPath = path.join(appAbs, "index.html");

      let hasPackageJson = false;
      let appName = entry.name;
      const appFrameworks = [];

      try {
        const pkgStat = fs.lstatSync(pkgPath);
        if (pkgStat.isFile() && !pkgStat.isSymbolicLink()) {
          hasPackageJson = true;
          const raw = fs.readFileSync(pkgPath, "utf8");
          const parsed = safeParseJson(raw);
          if (parsed.ok && parsed.value && typeof parsed.value === "object") {
            if (typeof parsed.value.name === "string" && parsed.value.name.trim()) {
              appName = parsed.value.name.trim();
            }
            const deps = {
              ...(parsed.value.dependencies || {}),
              ...(parsed.value.devDependencies || {}),
            };
            if (deps.next) appFrameworks.push("nextjs");
            else if (deps.react) appFrameworks.push("react");
            if (deps.nuxt) appFrameworks.push("nuxt");
            else if (deps.vue) appFrameworks.push("vue");
            if (deps["@sveltejs/kit"]) appFrameworks.push("sveltekit");
            else if (deps.svelte) appFrameworks.push("svelte");
            if (deps.astro) appFrameworks.push("astro");
            if (deps["solid-js"]) appFrameworks.push("solid");
            if (deps["@angular/core"]) appFrameworks.push("angular");
          }
        }
      } catch {
        // No package.json in candidate directory
      }

      let hasIndexHtml = false;
      try {
        const htmlStat = fs.lstatSync(htmlPath);
        hasIndexHtml = htmlStat.isFile() && !htmlStat.isSymbolicLink();
      } catch {
        // No index.html
      }

      if (hasPackageJson || hasIndexHtml) {
        candidateDirs.set(appRel, {
          name: appName,
          relativePath: appRel,
          hasPackageJson,
          frameworks: appFrameworks.length > 0 ? appFrameworks : hasIndexHtml ? ["plain-html"] : [],
        });
      }
    }
  }

  return [...candidateDirs.values()].sort((a, b) => a.relativePath.localeCompare(b.relativePath));
}

/**
 * Inspect a project directory statically and return a structured ProjectInspection.
 *
 * @param {string} projectDir
 * @param {Partial<typeof DEFAULT_SCAN_LIMITS>} [options]
 */
export function inspectProject(projectDir, options = {}) {
  const limits = normalizeLimits(options);
  const projectRoot = resolveProjectRoot(projectDir);

  const coverage = {
    filesScanned: 0,
    bytesScanned: 0,
    truncated: false,
    truncationReasons: [],
    skippedSymlinks: 0,
    errors: [],
    limits,
  };
  const truncationReasonSet = new Set();
  const warnings = [];

  const markTruncated = (reason) => {
    coverage.truncated = true;
    if (!truncationReasonSet.has(reason)) {
      truncationReasonSet.add(reason);
      coverage.truncationReasons.push(reason);
    }
  };

  let rootStat = null;
  try {
    rootStat = fs.statSync(projectRoot);
  } catch (err) {
    warnings.push(`Project directory does not exist: ${projectRoot}`);
    return {
      projectRoot,
      exists: false,
      workspace: {
        isMonorepo: false,
        manager: null,
        patterns: [],
        candidateApps: [],
        selectedApp: null,
        note: null,
      },
      frameworks: [],
      buildTools: [],
      stylingSystems: [],
      componentLibraries: [],
      components: [],
      designSystem: {
        files: [],
        cssCustomPropertyCount: 0,
        hasDtcgTokens: false,
        hasDesignDoc: false,
        hasThemeConfig: false,
        maturity: "none",
        observation: "Project directory does not exist.",
      },
      fonts: [],
      assets: {
        images: 0,
        svgs: 0,
        videos: 0,
        fonts: 0,
        totalCount: 0,
        directories: [],
      },
      iconLibraries: [],
      animationLibraries: [],
      preservationRecommendations: [],
      inspectionCoverage: coverage,
      warnings,
    };
  }

  if (!rootStat.isDirectory()) {
    warnings.push(`Project path is not a directory: ${projectRoot}`);
    return {
      projectRoot,
      exists: false,
      workspace: {
        isMonorepo: false,
        manager: null,
        patterns: [],
        candidateApps: [],
        selectedApp: null,
        note: null,
      },
      frameworks: [],
      buildTools: [],
      stylingSystems: [],
      componentLibraries: [],
      components: [],
      designSystem: {
        files: [],
        cssCustomPropertyCount: 0,
        hasDtcgTokens: false,
        hasDesignDoc: false,
        hasThemeConfig: false,
        maturity: "none",
        observation: "Project path is not a directory.",
      },
      fonts: [],
      assets: {
        images: 0,
        svgs: 0,
        videos: 0,
        fonts: 0,
        totalCount: 0,
        directories: [],
      },
      iconLibraries: [],
      animationLibraries: [],
      preservationRecommendations: [],
      inspectionCoverage: coverage,
      warnings,
    };
  }

  const state = {
    frameworks: new Map(),
    buildTools: new Map(),
    stylingSystems: new Map(),
    componentLibraries: new Map(),
    iconLibraries: new Map(),
    animationLibraries: new Map(),
    fonts: new Set(),
  };

  const workspace = {
    isMonorepo: false,
    manager: null,
    patterns: [],
    candidateApps: [],
    selectedApp: null,
    note: null,
  };

  const designSystemFiles = [];
  let cssCustomPropertyCount = 0;
  let hasDtcgTokens = false;
  let hasDesignDoc = false;
  let hasThemeConfig = false;
  let hasShadcnConfig = false;
  let hasUiComponentsDir = false;
  let htmlFileCount = 0;
  let plainCssFileCount = 0;

  const assets = {
    images: 0,
    svgs: 0,
    videos: 0,
    fonts: 0,
    totalCount: 0,
    directories: new Set(),
  };

  /** @type {Array<{ absPath: string, relPath: string, ext: string, content: string }>} */
  const candidateComponentFiles = [];

  // Breadth-first traversal for deterministic, depth-bounded scanning
  /** @type {Array<{ dirAbs: string, relDir: string, depth: number }>} */
  const queue = [{ dirAbs: projectRoot, relDir: "", depth: 0 }];

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) break;

    let entries;
    try {
      entries = fs.readdirSync(current.dirAbs, { withFileTypes: true });
    } catch (err) {
      coverage.errors.push({
        path: current.relDir || ".",
        code: err && typeof err === "object" ? err.code || "READDIR_ERROR" : "READDIR_ERROR",
        message: err instanceof Error ? err.message : String(err),
      });
      continue;
    }

    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      const entryAbs = path.join(current.dirAbs, entry.name);
      const relPosix = current.relDir ? `${current.relDir}/${entry.name}` : entry.name;

      // Never follow symlinks
      if (entry.isSymbolicLink()) {
        coverage.skippedSymlinks += 1;
        continue;
      }

      if (entry.isDirectory()) {
        if (EXCLUDED_DIR_SET.has(entry.name)) {
          continue;
        }
        if (entry.name.toLowerCase() === "ui" && current.relDir.toLowerCase().includes("component")) {
          hasUiComponentsDir = true;
        }
        if (["public", "assets", "static", "images", "img", "fonts"].includes(entry.name.toLowerCase())) {
          assets.directories.add(relPosix);
        }
        if (current.depth + 1 > limits.maxDepth) {
          markTruncated("maxDepth");
          continue;
        }
        queue.push({ dirAbs: entryAbs, relDir: relPosix, depth: current.depth + 1 });
        continue;
      }

      if (!entry.isFile()) {
        continue;
      }

      if (coverage.filesScanned >= limits.maxFiles) {
        markTruncated("maxFiles");
        break;
      }

      let stat;
      try {
        stat = fs.lstatSync(entryAbs);
      } catch (err) {
        coverage.errors.push({
          path: relPosix,
          code: err && typeof err === "object" ? err.code || "STAT_ERROR" : "STAT_ERROR",
          message: err instanceof Error ? err.message : String(err),
        });
        continue;
      }

      if (stat.isSymbolicLink()) {
        coverage.skippedSymlinks += 1;
        continue;
      }

      coverage.filesScanned += 1;

      const lowerName = entry.name.toLowerCase();
      const ext = path.extname(lowerName);

      // Asset accounting
      if (IMAGE_EXTENSIONS.has(ext)) {
        assets.images += 1;
        assets.totalCount += 1;
        continue;
      }
      if (ext === ".svg") {
        assets.svgs += 1;
        assets.totalCount += 1;
        continue;
      }
      if (VIDEO_EXTENSIONS.has(ext)) {
        assets.videos += 1;
        assets.totalCount += 1;
        continue;
      }
      if (FONT_EXTENSIONS.has(ext)) {
        assets.fonts += 1;
        assets.totalCount += 1;
        state.fonts.add(`local:${path.basename(entry.name, ext)}`);
        continue;
      }

      // Config-file filename signals (even before reading content)
      if (/^next\.config\.(?:js|mjs|cjs|ts)$/.test(lowerName)) {
        recordDetection(state.frameworks, "nextjs", relPosix);
      } else if (/^nuxt\.config\.(?:js|mjs|cjs|ts)$/.test(lowerName)) {
        recordDetection(state.frameworks, "nuxt", relPosix);
      } else if (/^astro\.config\.(?:js|mjs|cjs|ts)$/.test(lowerName)) {
        recordDetection(state.frameworks, "astro", relPosix);
      } else if (/^angular\.json$/.test(lowerName)) {
        recordDetection(state.frameworks, "angular", relPosix);
      } else if (/^vite\.config\.(?:js|mjs|cjs|ts)$/.test(lowerName)) {
        recordDetection(state.buildTools, "vite", relPosix);
      } else if (/^webpack\.config\.(?:js|mjs|cjs|ts)$/.test(lowerName)) {
        recordDetection(state.buildTools, "webpack", relPosix);
      } else if (/^tailwind\.config\.(?:js|mjs|cjs|ts)$/.test(lowerName)) {
        recordDetection(state.stylingSystems, "tailwind", relPosix);
        hasThemeConfig = true;
      } else if (lowerName === "turbo.json" || lowerName === "nx.json" || lowerName === "lerna.json") {
        workspace.isMonorepo = true;
      }

      if (/\.module\.(?:css|scss|sass|less)$/.test(lowerName)) {
        recordDetection(state.stylingSystems, "css-modules", relPosix);
      } else if (ext === ".scss" || ext === ".sass") {
        recordDetection(state.stylingSystems, "sass", relPosix);
      } else if (ext === ".css") {
        plainCssFileCount += 1;
      } else if (ext === ".html" || ext === ".htm") {
        htmlFileCount += 1;
      } else if (ext === ".vue") {
        recordDetection(state.frameworks, "vue", relPosix);
      } else if (ext === ".svelte") {
        recordDetection(state.frameworks, "svelte", relPosix);
      } else if (ext === ".astro") {
        recordDetection(state.frameworks, "astro", relPosix);
      }

      if (!TEXT_EXTENSIONS.has(ext)) {
        continue;
      }

      if (stat.size > limits.maxBytesPerFile) {
        markTruncated("maxBytesPerFile");
        continue;
      }
      if (coverage.bytesScanned + stat.size > limits.maxTotalBytes) {
        markTruncated("maxTotalBytes");
        continue;
      }

      let content;
      try {
        content = fs.readFileSync(entryAbs, "utf8");
      } catch (err) {
        coverage.errors.push({
          path: relPosix,
          code: err && typeof err === "object" ? err.code || "READ_ERROR" : "READ_ERROR",
          message: err instanceof Error ? err.message : String(err),
        });
        continue;
      }
      coverage.bytesScanned += Buffer.byteLength(content, "utf8");

      // Root or nested package.json
      if (lowerName === "package.json") {
        const parsed = safeParseJson(content);
        if (!parsed.ok) {
          warnings.push(`Malformed JSON in ${relPosix}: ${parsed.error}`);
          coverage.errors.push({
            path: relPosix,
            code: "INVALID_JSON",
            message: parsed.error || "Malformed JSON",
          });
        } else if (parsed.value && typeof parsed.value === "object" && !Array.isArray(parsed.value)) {
          analyzePackageJson(parsed.value, relPosix, state);
          if (current.depth === 0 && parsed.value.workspaces) {
            const wsPatterns = Array.isArray(parsed.value.workspaces)
              ? parsed.value.workspaces
              : Array.isArray(parsed.value.workspaces.packages)
                ? parsed.value.workspaces.packages
                : [];
            if (wsPatterns.length > 0) {
              workspace.isMonorepo = true;
              workspace.patterns = [...new Set([...workspace.patterns, ...wsPatterns])];
              if (!workspace.manager) {
                if (fs.existsSync(path.join(projectRoot, "yarn.lock"))) {
                  workspace.manager = "yarn";
                } else if (fs.existsSync(path.join(projectRoot, "pnpm-lock.yaml"))) {
                  workspace.manager = "pnpm";
                } else {
                  workspace.manager = "npm";
                }
              }
            }
          }
        }
        continue;
      }

      // pnpm-workspace.yaml
      if (lowerName === "pnpm-workspace.yaml" && current.depth === 0) {
        const patterns = parsePnpmWorkspacePatterns(content);
        if (patterns.length > 0) {
          workspace.isMonorepo = true;
          workspace.manager = "pnpm";
          workspace.patterns = [...new Set([...workspace.patterns, ...patterns])];
        }
        continue;
      }

      // svelte.config.* -> detect sveltekit adapter
      if (/^svelte\.config\.(?:js|mjs|cjs|ts)$/.test(lowerName)) {
        if (/@sveltejs\/adapter-/.test(content) || /\bkit\s*:/.test(content)) {
          recordDetection(state.frameworks, "sveltekit", relPosix);
        }
      }

      // components.json (shadcn/ui local registry)
      if (lowerName === "components.json") {
        const parsed = safeParseJson(content);
        if (parsed.ok && parsed.value && typeof parsed.value === "object") {
          const schemaStr = typeof parsed.value.$schema === "string" ? parsed.value.$schema : "";
          if (
            schemaStr.includes("shadcn") ||
            (parsed.value.aliases && typeof parsed.value.aliases === "object" && parsed.value.aliases.ui)
          ) {
            hasShadcnConfig = true;
            recordDetection(state.componentLibraries, "shadcn-local", relPosix);
          }
        }
      }

      // CSS content signals
      if (ext === ".css" || ext === ".scss" || ext === ".sass") {
        if (/@import\s+["']tailwindcss["']|@theme\s*\{/.test(content)) {
          recordDetection(state.stylingSystems, "tailwind-v4", relPosix);
        } else if (/@tailwind\s+(?:base|components|utilities)\b/.test(content)) {
          if (!state.stylingSystems.has("tailwind-v4")) {
            recordDetection(state.stylingSystems, "tailwind", relPosix);
          }
        }
        if (/@view-transition\b/.test(content)) {
          recordDetection(state.animationLibraries, "view-transitions", relPosix);
        }
      }

      // Framework-scoped style detection
      if (ext === ".vue" && /<style\b[^>]*\bscoped\b/i.test(content)) {
        recordDetection(state.stylingSystems, "framework-scoped", relPosix);
      } else if ((ext === ".svelte" || ext === ".astro") && /<style\b/i.test(content)) {
        recordDetection(state.stylingSystems, "framework-scoped", relPosix);
      }

      // CSS-in-JS import detection in code files
      if (ext === ".js" || ext === ".jsx" || ext === ".ts" || ext === ".tsx") {
        if (/from\s+["']styled-components["']/.test(content)) {
          recordDetection(state.stylingSystems, "styled-components", relPosix);
        }
        if (/from\s+["']@emotion\/(?:react|styled)["']/.test(content)) {
          recordDetection(state.stylingSystems, "emotion", relPosix);
        }
        if (/from\s+["']react["']/.test(content)) {
          recordDetection(state.frameworks, "react", relPosix);
        }
      }

      // Font signals
      extractFontsFromContent(content, ext, state.fonts);

      // Design-system file signals
      const dsHit = classifyDesignSystemFile(relPosix, content);
      if (dsHit) {
        designSystemFiles.push({ relativePath: relPosix, kind: dsHit.kind });
        cssCustomPropertyCount += dsHit.cssVarCount;
        if (dsHit.isDtcg) hasDtcgTokens = true;
        if (dsHit.kind === "design-doc") hasDesignDoc = true;
        if (dsHit.kind === "tailwind-config" || dsHit.kind === "component-registry-config") {
          hasThemeConfig = true;
        }
      }

      // Component inventory candidate
      if (isComponentFile(relPosix, ext, content)) {
        candidateComponentFiles.push({ absPath: entryAbs, relPath: relPosix, ext, content });
      }
    }

    if (coverage.filesScanned >= limits.maxFiles) {
      break;
    }
  }

  // Finalize plain-html and plain-css fallbacks
  if (state.frameworks.size === 0 && htmlFileCount > 0) {
    recordDetection(state.frameworks, "plain-html", "html-files");
  }
  if (plainCssFileCount > 0 && !state.stylingSystems.has("tailwind-v4")) {
    recordDetection(state.stylingSystems, "plain-css", "css-files");
  }
  if (hasShadcnConfig && hasUiComponentsDir) {
    recordDetection(state.componentLibraries, "shadcn-local", "components/ui");
  }

  // If tailwind-v4 is detected alongside generic tailwind from tailwind.config.*, keep tailwind-v4 primary
  if (state.stylingSystems.has("tailwind-v4") && state.stylingSystems.has("tailwind")) {
    const v4 = state.stylingSystems.get("tailwind-v4");
    const v3 = state.stylingSystems.get("tailwind");
    for (const ev of v3.evidence) v4.evidence.add(ev);
    state.stylingSystems.delete("tailwind");
  }

  // Workspace candidate apps discovery (never arbitrarily pick one)
  if (workspace.isMonorepo) {
    workspace.candidateApps = discoverCandidateApps(projectRoot, workspace.patterns);
    if (workspace.candidateApps.length > 1) {
      workspace.note = `Detected ${workspace.candidateApps.length} candidate apps/packages in monorepo; confirm target app explicitly before editing.`;
    } else if (workspace.candidateApps.length === 1) {
      workspace.note = `Detected monorepo layout with 1 candidate app (${workspace.candidateApps[0].relativePath}); confirm target scope before editing.`;
    }
  }

  // Build compact component inventory
  const detectedFrameworkIds = new Set(state.frameworks.keys());
  const components = [];
  for (const cand of candidateComponentFiles) {
    if (components.length >= limits.maxComponents) {
      markTruncated("maxComponents");
      break;
    }
    const baseName = path.posix.basename(cand.relPath, cand.ext);
    const exportsList = extractExports(cand.content, cand.ext, baseName);
    const primitiveDeps = extractPrimitiveDeps(cand.content);
    const name = exportsList[0] || baseName;

    components.push({
      name,
      relativePath: cand.relPath,
      category: inferComponentCategory(name, cand.relPath),
      framework: inferComponentFramework(cand.ext, cand.content, detectedFrameworkIds),
      exports: exportsList,
      primitiveDeps,
    });
  }
  components.sort((a, b) => a.relativePath.localeCompare(b.relativePath));

  // Compute descriptive design-system maturity observation
  let maturity = "none";
  let observation = "No dedicated design-system or token files detected.";
  if (hasDtcgTokens || (designSystemFiles.length >= 2 && (cssCustomPropertyCount >= 10 || hasDesignDoc))) {
    maturity = "mature";
    observation = `Structured design system observed across ${designSystemFiles.length} file(s) with ${cssCustomPropertyCount} CSS custom property declarations${hasDtcgTokens ? " and DTCG token definitions" : ""}.`;
  } else if (designSystemFiles.length >= 2 || cssCustomPropertyCount >= 8 || hasShadcnConfig) {
    maturity = "structured";
    observation = `Dedicated theme/token configuration observed (${designSystemFiles.length} design-system file(s), ${cssCustomPropertyCount} CSS custom properties).`;
  } else if (designSystemFiles.length === 1 || cssCustomPropertyCount >= 3) {
    maturity = "emerging";
    observation = `Initial design tokens or theme configuration observed (${designSystemFiles.length} file(s), ${cssCustomPropertyCount} CSS custom properties).`;
  } else if (coverage.filesScanned > 0) {
    maturity = "ad-hoc";
    observation = "Project contains source files without centralized design-token files.";
  }

  // Build grounded preservation recommendations
  const frameworksList = serializeDetections(state.frameworks);
  const buildToolsList = serializeDetections(state.buildTools);
  const stylingList = serializeDetections(state.stylingSystems);
  const componentLibsList = serializeDetections(state.componentLibraries);
  const iconLibsList = serializeDetections(state.iconLibraries);
  const animationLibsList = serializeDetections(state.animationLibraries);

  const preservationRecommendations = [];
  if (frameworksList.length > 0) {
    preservationRecommendations.push(
      `Preserve existing framework stack (${frameworksList.map((f) => f.id).join(", ")}) and avoid introducing a competing UI framework.`,
    );
  }
  if (stylingList.length > 0) {
    preservationRecommendations.push(
      `Follow existing styling system (${stylingList.map((s) => s.id).join(", ")}) instead of mixing incompatible styling approaches.`,
    );
  }
  if (componentLibsList.length > 0) {
    preservationRecommendations.push(
      `Reuse existing component primitives (${componentLibsList.map((c) => c.id).join(", ")}) before introducing new UI packages.`,
    );
  }
  if (designSystemFiles.length > 0) {
    preservationRecommendations.push(
      `Respect existing design tokens and theme files (${designSystemFiles.slice(0, 3).map((d) => d.relativePath).join(", ")}) unless an explicit redesign is requested.`,
    );
  }
  if (workspace.isMonorepo && workspace.candidateApps.length > 1) {
    preservationRecommendations.push(
      `Confirm target workspace app among ${workspace.candidateApps.map((a) => a.relativePath).join(", ")} before modifying files.`,
    );
  }
  if (coverage.truncated) {
    warnings.push(`Project inspection was truncated (${coverage.truncationReasons.join(", ")}); counts may be partial.`);
  }

  return {
    projectRoot,
    exists: true,
    workspace,
    frameworks: frameworksList,
    buildTools: buildToolsList,
    stylingSystems: stylingList,
    componentLibraries: componentLibsList,
    components,
    designSystem: {
      files: designSystemFiles.sort((a, b) => a.relativePath.localeCompare(b.relativePath)),
      cssCustomPropertyCount,
      hasDtcgTokens,
      hasDesignDoc,
      hasThemeConfig,
      maturity,
      observation,
    },
    fonts: [...state.fonts].sort(),
    assets: {
      images: assets.images,
      svgs: assets.svgs,
      videos: assets.videos,
      fonts: assets.fonts,
      totalCount: assets.totalCount,
      directories: [...assets.directories].sort(),
    },
    iconLibraries: iconLibsList,
    animationLibraries: animationLibsList,
    preservationRecommendations,
    inspectionCoverage: coverage,
    warnings,
  };
}
