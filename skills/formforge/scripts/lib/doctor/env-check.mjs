/**
 * Formforge v6.0.0-alpha.4 Environment Detection & Host Compatibility (`ff doctor`).
 *
 * - Zero third-party runtime dependencies (Node.js >=18.18.0 built-ins + lib/core/* only).
 * - Zero import-time filesystem writes and strictly read-only diagnostics.
 * - Never auto-installs packages, never downloads browsers, never makes external network calls,
 *   never performs unrestricted filesystem scans, and never fabricates host capabilities.
 */
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { builtinModules, createRequire, isBuiltin } from "node:module";
import { ArgParseError, parseArgs } from "../core/args.mjs";
import {
  EXIT_CODES,
  buildEnvelope,
  buildErrorEnvelope,
  createTimer,
} from "../core/contract.mjs";
import { readJson } from "../core/io.mjs";
import {
  POLICY_ROOT,
  SKILL_ROOT,
  getRuntimePaths,
  resolveProjectRoot,
} from "../core/paths.mjs";

export const MINIMUM_NODE_VERSION = "18.18.0";

export const CAPABILITY_STATUS = Object.freeze({
  AVAILABLE: "AVAILABLE",
  NOT_FOUND: "NOT_FOUND",
  FOUND_BUT_UNVERIFIED: "FOUND_BUT_UNVERIFIED",
  UNSUPPORTED: "UNSUPPORTED",
  ENVIRONMENT_BLOCKED: "ENVIRONMENT_BLOCKED",
  UNKNOWN: "UNKNOWN",
});

const ALLOWED_STATUS_SET = new Set(Object.values(CAPABILITY_STATUS));

export const MEDIA_PROVIDER_STATUS = Object.freeze({
  AVAILABLE_VERIFIED: "AVAILABLE_VERIFIED",
  AVAILABLE_UNVERIFIED: "AVAILABLE_UNVERIFIED",
  NOT_INSTALLED: "NOT_INSTALLED",
  VERSION_INCOMPATIBLE: "VERSION_INCOMPATIBLE",
  UNSUPPORTED: "UNSUPPORTED",
  ENVIRONMENT_BLOCKED: "ENVIRONMENT_BLOCKED",
  UNKNOWN: "UNKNOWN",
});

export const OPTIONAL_MEDIA_PROVIDER_SPECS = Object.freeze([
  Object.freeze({
    providerId: "sharp",
    kind: "npm-package",
    packageName: "sharp",
    capabilities: Object.freeze(["resize", "webp", "avif"]),
  }),
  Object.freeze({
    providerId: "cwebp",
    kind: "cli-binary",
    binaries: Object.freeze(["cwebp"]),
    versionArgs: Object.freeze(["-version"]),
    capabilities: Object.freeze(["webp"]),
  }),
  Object.freeze({
    providerId: "avifenc",
    kind: "cli-binary",
    binaries: Object.freeze(["avifenc"]),
    versionArgs: Object.freeze(["--version"]),
    capabilities: Object.freeze(["avif"]),
  }),
  Object.freeze({
    providerId: "vite-imagetools",
    kind: "npm-package",
    packageName: "vite-imagetools",
    capabilities: Object.freeze(["srcset"]),
  }),
  Object.freeze({
    providerId: "next/image",
    kind: "framework-native",
    packageName: "next",
    capabilities: Object.freeze(["srcset"]),
  }),
  Object.freeze({
    providerId: "astro:assets",
    kind: "framework-native",
    packageName: "astro",
    capabilities: Object.freeze(["srcset"]),
  }),
  Object.freeze({
    providerId: "ffmpeg",
    kind: "cli-binary",
    binaries: Object.freeze(["ffmpeg"]),
    versionArgs: Object.freeze(["-version"]),
    capabilities: Object.freeze(["video"]),
  }),
  Object.freeze({
    providerId: "fonttools",
    kind: "cli-binary",
    binaries: Object.freeze(["pyftsubset", "fonttools"]),
    versionArgs: Object.freeze(["--help"]),
    capabilities: Object.freeze(["subset"]),
  }),
]);

export const HOST_CAPABILITY_KEYS = Object.freeze([
  "nativeSubagents",
  "independentContexts",
  "concurrentExecution",
  "multimodalVision",
  "browserTools",
  "webDiscovery",
  "terminalExecution",
  "fileEditing",
  "hooks",
  "persistentState",
]);

const SKILL_BUNDLE_REQUIRED_PATHS = Object.freeze([
  "SKILL.md",
  "package.json",
  "assets/schemas/tool-envelope.schema.json",
  "scripts/lib/core/contract.mjs",
  "scripts/lib/core/paths.mjs",
  "scripts/lib/core/args.mjs",
  "scripts/lib/core/io.mjs",
  "scripts/lib/core/schema.mjs",
]);

const LOCKFILE_MANAGERS = Object.freeze([
  { file: "package-lock.json", manager: "npm" },
  { file: "pnpm-lock.yaml", manager: "pnpm" },
  { file: "yarn.lock", manager: "yarn" },
  { file: "bun.lockb", manager: "bun" },
]);

const OPTIONAL_PACKAGES = Object.freeze([
  "playwright-core",
  "playwright",
  "axe-core",
  "sharp",
  "jimp",
]);

const OPTIONAL_BINARIES = Object.freeze(["cwebp", "avifenc"]);

const ALPHA6_COMMAND_AVAILABILITY = Object.freeze({
  doctor: "IMPLEMENTED",
  route: "IMPLEMENTED",
  extract: "IMPLEMENTED",
  direction: "IMPLEMENTED",
  tokens: "IMPLEMENTED",
  discover: "IMPLEMENTED",
  assets: "IMPLEMENTED",
  verify: "IMPLEMENTED",
  handoff: "IMPLEMENTED",
});

const ALPHA6_COMMAND_OPERATIONS = Object.freeze({
  verify: Object.freeze({
    inspect: "IMPLEMENTED",
    experiment: "IMPLEMENTED",
    contactSheet: "IMPLEMENTED",
    exportPatch: "IMPLEMENTED",
  }),
  handoff: Object.freeze({
    applyPatch: "IMPLEMENTED",
    init: "IMPLEMENTED",
    lock: "IMPLEMENTED",
    unlock: "IMPLEMENTED",
    protect: "IMPLEMENTED",
    enqueue: "IMPLEMENTED",
    resolve: "IMPLEMENTED",
    checkpoint: "IMPLEMENTED",
    rollback: "IMPLEMENTED",
    evaluate: "IMPLEMENTED",
    budget: "IMPLEMENTED",
    status: "IMPLEMENTED",
    resume: "IMPLEMENTED",
    stop: "IMPLEMENTED",
    done: "IMPLEMENTED",
    seal: "IMPLEMENTED",
  }),
  plannedMilestoneForUnavailableOps: null,
});

const MAX_PATH_DIRS = 64;
const MAX_PLAYWRIGHT_CACHE_ENTRIES = 64;
const LOOPBACK_TIMEOUT_MS = 1500;

/**
 * Parse a semver string (`v18.20.4` or `18.18.0`) into [major, minor, patch].
 * Returns null if unparseable.
 * @param {string} raw
 * @returns {[number, number, number] | null}
 */
export function parseSemver(raw) {
  if (typeof raw !== "string") return null;
  const match = raw.trim().match(/^v?(\d+)\.(\d+)\.(\d+)/);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/**
 * Compare two semver strings. Returns -1, 0, or 1 (or null if either is invalid).
 * @param {string} actual
 * @param {string} minimum
 * @returns {number | null}
 */
export function compareSemver(actual, minimum) {
  const a = parseSemver(actual);
  const b = parseSemver(minimum);
  if (!a || !b) return null;
  for (let i = 0; i < 3; i += 1) {
    if (a[i] > b[i]) return 1;
    if (a[i] < b[i]) return -1;
  }
  return 0;
}

/**
 * Load the declarative providers policy JSON safely.
 * @param {string} [skillRoot]
 * @returns {Record<string, any> | null}
 */
function loadProvidersPolicy(skillRoot = SKILL_ROOT) {
  const policyPath =
    skillRoot === SKILL_ROOT
      ? path.join(POLICY_ROOT, "providers.json")
      : path.join(skillRoot, "assets", "policy", "providers.json");
  try {
    const parsed = readJson(policyPath);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Check whether a Node.js built-in module is available.
 * @param {string} specifier
 * @returns {boolean}
 */
function hasBuiltinModule(specifier) {
  if (typeof isBuiltin === "function") {
    return isBuiltin(specifier);
  }
  const bare = specifier.replace(/^node:/, "");
  return builtinModules.includes(specifier) || builtinModules.includes(bare);
}

/**
 * Verify skill bundle integrity (read-only existence checks on required files).
 * @param {string} skillRoot
 * @returns {{ intact: boolean, checked: number, missing: string[] }}
 */
function checkSkillBundleIntegrity(skillRoot) {
  const missing = [];
  for (const relPath of SKILL_BUNDLE_REQUIRED_PATHS) {
    const fullPath = path.join(skillRoot, relPath);
    try {
      const stat = fs.statSync(fullPath);
      if (!stat.isFile()) {
        missing.push(relPath);
      }
    } catch {
      missing.push(relPath);
    }
  }
  return {
    intact: missing.length === 0,
    checked: SKILL_BUNDLE_REQUIRED_PATHS.length,
    missing,
  };
}

/**
 * Safely read a project's package.json without executing code or throwing.
 * @param {string} projectDir
 * @returns {Record<string, any> | null}
 */
function readProjectPackageJson(projectDir) {
  const pkgPath = path.join(projectDir, "package.json");
  try {
    const stat = fs.statSync(pkgPath);
    if (!stat.isFile()) return null;
    const parsed = readJson(pkgPath);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Detect project package manager via read-only lockfile inspection and package.json metadata.
 * @param {string} projectDir
 * @param {Record<string, any> | null} pkgJson
 */
function detectPackageManager(projectDir, pkgJson) {
  const lockfiles = [];
  let detected = null;

  for (const entry of LOCKFILE_MANAGERS) {
    try {
      const stat = fs.statSync(path.join(projectDir, entry.file));
      if (stat.isFile()) {
        lockfiles.push(entry.file);
        if (detected === null) {
          detected = entry.manager;
        }
      }
    } catch {
      // Lockfile not present
    }
  }

  const declaredField =
    pkgJson && typeof pkgJson.packageManager === "string" && pkgJson.packageManager.trim().length > 0
      ? pkgJson.packageManager.trim()
      : null;

  if (detected === null && declaredField) {
    const prefix = declaredField.split("@")[0];
    if (["npm", "pnpm", "yarn", "bun"].includes(prefix)) {
      detected = prefix;
    }
  }

  return {
    detected,
    lockfiles,
    declaredField,
  };
}

/**
 * Test whether a candidate binary path exists as a regular file and is executable.
 * Distinguishes ENOENT from EACCES/EPERM.
 * @param {string} candidatePath
 * @param {string} platform
 * @returns {{ ok: boolean, blocked: boolean }}
 */
function probeExecutable(candidatePath, platform) {
  try {
    const stat = fs.statSync(candidatePath);
    if (!stat.isFile()) {
      return { ok: false, blocked: false };
    }
    if (platform !== "win32") {
      fs.accessSync(candidatePath, fs.constants.X_OK);
    } else {
      fs.accessSync(candidatePath, fs.constants.F_OK);
    }
    return { ok: true, blocked: false };
  } catch (err) {
    const code = err && typeof err === "object" ? err.code : undefined;
    if (code === "EACCES" || code === "EPERM") {
      return { ok: false, blocked: true };
    }
    return { ok: false, blocked: false };
  }
}

/**
 * Bounded inspection of Playwright browser cache directory (single directory level only).
 * @param {Record<string, string | undefined>} env
 * @param {string} platform
 * @returns {{ path: string | null, blocked: boolean }}
 */
function probePlaywrightCache(env, platform) {
  let cacheDir = env.PLAYWRIGHT_BROWSERS_PATH || "";
  if (!cacheDir) {
    const home = env.HOME || env.USERPROFILE || os.homedir();
    if (!home) return { path: null, blocked: false };
    if (platform === "darwin") {
      cacheDir = path.join(home, "Library", "Caches", "ms-playwright");
    } else if (platform === "win32") {
      const localAppData = env.LOCALAPPDATA || path.join(home, "AppData", "Local");
      cacheDir = path.join(localAppData, "ms-playwright");
    } else {
      cacheDir = path.join(home, ".cache", "ms-playwright");
    }
  }

  let entries;
  try {
    entries = fs.readdirSync(cacheDir, { withFileTypes: true });
  } catch (err) {
    const code = err && typeof err === "object" ? err.code : undefined;
    return { path: null, blocked: code === "EACCES" || code === "EPERM" };
  }

  const relCandidates =
    platform === "darwin"
      ? [
          "chrome-mac/Chromium.app/Contents/MacOS/Chromium",
          "chrome-mac/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
          "chrome-mac-arm64/Chromium.app/Contents/MacOS/Chromium",
          "chrome-headless-shell-mac-arm64/chrome-headless-shell",
          "chrome-headless-shell-mac-x64/chrome-headless-shell",
        ]
      : platform === "win32"
        ? [
            "chrome-win/chrome.exe",
            "chrome-win64/chrome.exe",
            "chrome-headless-shell-win64/chrome-headless-shell.exe",
          ]
        : [
            "chrome-linux/chrome",
            "chrome-linux/headless_shell",
            "chrome-linux64/chrome",
            "chrome-linux64/headless_shell",
            "chrome-headless-shell-linux64/chrome-headless-shell",
          ];

  const sortedEntries = [...entries].sort((a, b) => {
    const aShell = a.name.includes("headless_shell") ? 1 : 0;
    const bShell = b.name.includes("headless_shell") ? 1 : 0;
    if (aShell !== bShell) return aShell - bShell;
    return a.name.localeCompare(b.name);
  });

  let inspected = 0;
  let sawBlocked = false;
  for (const entry of sortedEntries) {
    if (inspected >= MAX_PLAYWRIGHT_CACHE_ENTRIES) break;
    if (!entry.isDirectory()) continue;
    if (!entry.name.startsWith("chromium")) continue;
    inspected += 1;

    for (const rel of relCandidates) {
      const candidate = path.join(cacheDir, entry.name, rel);
      const probe = probeExecutable(candidate, platform);
      if (probe.ok) {
        return { path: candidate, blocked: false };
      }
      if (probe.blocked) {
        sawBlocked = true;
      }
    }
  }

  return { path: null, blocked: sawBlocked };
}

/**
 * Bounded browser capability detection.
 * Never downloads browsers, never launches a browser in alpha.2 (launchVerified is always false).
 * @param {{ env?: Record<string, string | undefined>, platform?: string, providersPolicy?: Record<string, any> | null, warnings?: string[] }} [params]
 */
export function detectBrowser({
  env = process.env,
  platform = process.platform,
  providersPolicy = loadProvidersPolicy(),
  warnings = [],
} = {}) {
  const checkedSources = ["CHROME_PATH", "platform-paths", "playwright-cache"];
  let sawBlocked = false;

  // 1. Explicit CHROME_PATH environment variable
  const chromePath = typeof env.CHROME_PATH === "string" ? env.CHROME_PATH.trim() : "";
  if (chromePath.length > 0) {
    const probe = probeExecutable(chromePath, platform);
    if (probe.ok) {
      return {
        status: CAPABILITY_STATUS.FOUND_BUT_UNVERIFIED,
        executablePath: chromePath,
        source: "CHROME_PATH",
        launchVerified: false,
        checkedSources,
      };
    }
    if (probe.blocked) {
      sawBlocked = true;
      warnings.push(`CHROME_PATH is not executable due to permissions: ${chromePath}`);
    } else {
      warnings.push(`CHROME_PATH does not point to an existing executable: ${chromePath}`);
    }
  }

  // 2. Standard platform paths from providers.json
  const platformPathsMap = providersPolicy?.browserProviders?.chromium?.platformPaths ?? {
    linux: [
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser",
      "/usr/bin/google-chrome",
      "/usr/bin/google-chrome-stable",
      "/snap/bin/chromium",
    ],
    darwin: [
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
    ],
    win32: [
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    ],
  };

  const platformKnown = Object.prototype.hasOwnProperty.call(platformPathsMap, platform);
  const candidates = platformKnown && Array.isArray(platformPathsMap[platform])
    ? platformPathsMap[platform]
    : [];

  for (const candidate of candidates) {
    const probe = probeExecutable(candidate, platform);
    if (probe.ok) {
      return {
        status: CAPABILITY_STATUS.FOUND_BUT_UNVERIFIED,
        executablePath: candidate,
        source: "platform-path",
        launchVerified: false,
        checkedSources,
      };
    }
    if (probe.blocked) {
      sawBlocked = true;
    }
  }

  // 3. Bounded Playwright cache check
  const cacheProbe = probePlaywrightCache(env, platform);
  if (cacheProbe.path) {
    return {
      status: CAPABILITY_STATUS.FOUND_BUT_UNVERIFIED,
      executablePath: cacheProbe.path,
      source: "playwright-cache",
      launchVerified: false,
      checkedSources,
    };
  }
  if (cacheProbe.blocked) {
    sawBlocked = true;
  }

  if (sawBlocked) {
    return {
      status: CAPABILITY_STATUS.ENVIRONMENT_BLOCKED,
      executablePath: null,
      source: null,
      launchVerified: false,
      checkedSources,
    };
  }

  if (!platformKnown) {
    return {
      status: CAPABILITY_STATUS.UNSUPPORTED,
      executablePath: null,
      source: null,
      launchVerified: false,
      checkedSources,
    };
  }

  return {
    status: CAPABILITY_STATUS.NOT_FOUND,
    executablePath: null,
    source: null,
    launchVerified: false,
    checkedSources,
  };
}

/**
 * Bounded PATH lookup for a CLI binary without spawning external processes.
 * @param {string} binaryName
 * @param {Record<string, string | undefined>} env
 * @param {string} platform
 * @returns {{ status: string, path: string | null }}
 */
function findBinaryInPath(binaryName, env, platform) {
  const rawPath = env.PATH || env.Path || "";
  if (typeof rawPath !== "string" || rawPath.trim().length === 0) {
    return { status: CAPABILITY_STATUS.NOT_FOUND, path: null };
  }

  const dirs = rawPath.split(path.delimiter);
  const seen = new Set();
  const extensions =
    platform === "win32" ? [".exe", ".cmd", ".bat", ""] : [""];

  for (const dir of dirs) {
    if (seen.size >= MAX_PATH_DIRS) break;
    const trimmed = dir.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);

    for (const ext of extensions) {
      const candidate = path.join(trimmed, `${binaryName}${ext}`);
      const probe = probeExecutable(candidate, platform);
      if (probe.ok) {
        return { status: CAPABILITY_STATUS.AVAILABLE, path: candidate };
      }
    }
  }

  return { status: CAPABILITY_STATUS.NOT_FOUND, path: null };
}

/**
 * Detect optional npm packages (declared in package.json vs resolvable via createRequire().resolve)
 * and optional CLI binaries via bounded PATH lookup.
 * Never imports heavyweight packages.
 * @param {{ projectDir: string, pkgJson: Record<string, any> | null, env: Record<string, string | undefined>, platform: string }} params
 */
function detectOptionalDependencies({ projectDir, pkgJson, env, platform }) {
  const declaredDeps = new Set();
  if (pkgJson) {
    for (const section of [
      "dependencies",
      "devDependencies",
      "optionalDependencies",
      "peerDependencies",
    ]) {
      const map = pkgJson[section];
      if (map && typeof map === "object" && !Array.isArray(map)) {
        for (const name of Object.keys(map)) {
          declaredDeps.add(name);
        }
      }
    }
  }

  let projectRequire = null;
  try {
    projectRequire = createRequire(path.join(projectDir, "package.json"));
  } catch {
    projectRequire = null;
  }

  const packages = {};
  for (const pkgName of OPTIONAL_PACKAGES) {
    const declared = declaredDeps.has(pkgName);
    let resolvable = false;
    if (projectRequire) {
      try {
        projectRequire.resolve(pkgName);
        resolvable = true;
      } catch {
        resolvable = false;
      }
    }
    packages[pkgName] = {
      declared,
      resolvable,
      status: resolvable ? CAPABILITY_STATUS.AVAILABLE : CAPABILITY_STATUS.NOT_FOUND,
    };
  }

  const binaries = {};
  for (const binName of OPTIONAL_BINARIES) {
    binaries[binName] = findBinaryInPath(binName, env, platform);
  }

  return { packages, binaries };
}

/**
 * Extract the first semantic version triple from a version string or semver range.
 * @param {string | null | undefined} raw
 * @returns {string | null}
 */
function extractSemverTriple(raw) {
  if (typeof raw !== "string") return null;
  const m = raw.match(/(\d+)\.(\d+)\.(\d+)/);
  if (m) return `${m[1]}.${m[2]}.${m[3]}`;
  const m2 = raw.match(/(\d+)\.(\d+)/);
  if (m2) return `${m2[1]}.${m2[2]}.0`;
  return null;
}

/**
 * Inspect a package's installed metadata without executing its JS entrypoints.
 * @param {string} projectDir
 * @param {NodeRequire | null} projectRequire
 * @param {string} packageName
 * @returns {{ resolvable: boolean, version: string | null, enginesNode: string | null, source: string | null }}
 */
function resolvePackageMetadataReadOnly(projectDir, projectRequire, packageName) {
  const tryReadPkgJson = (pkgJsonPath) => {
    try {
      const parsed = readJson(pkgJsonPath);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return {
          resolvable: true,
          version: typeof parsed.version === "string" ? parsed.version : null,
          enginesNode: typeof parsed.engines?.node === "string" ? parsed.engines.node : null,
          source: "node_modules",
        };
      }
    } catch {
      // Ignore unreadable package.json
    }
    return null;
  };

  const isWithinProject = (candidatePath) => {
    try {
      const rel = path.relative(path.resolve(projectDir), path.resolve(candidatePath));
      if (rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel))) {
        return true;
      }
      const realRoot = fs.realpathSync(projectDir);
      const realCand = fs.realpathSync(candidatePath);
      const realRel = path.relative(realRoot, realCand);
      return realRel === "" || (!realRel.startsWith("..") && !path.isAbsolute(realRel));
    } catch {
      return false;
    }
  };

  // 1. Try createRequire().resolve("<pkg>/package.json") scoped to projectDir
  if (projectRequire) {
    try {
      const resolvedPkgPath = projectRequire.resolve(`${packageName}/package.json`);
      if (isWithinProject(resolvedPkgPath)) {
        const meta = tryReadPkgJson(resolvedPkgPath);
        if (meta) return meta;
      }
    } catch {
      // Exports map may block /package.json; try resolving main entry without loading it
      try {
        const entryPath = projectRequire.resolve(packageName);
        if (isWithinProject(entryPath)) {
          let dir = path.dirname(entryPath);
          for (let depth = 0; depth < 6; depth += 1) {
            const candidate = path.join(dir, "package.json");
            const meta = tryReadPkgJson(candidate);
            if (meta) return meta;
            const parent = path.dirname(dir);
            if (parent === dir) break;
            dir = parent;
          }
          return { resolvable: true, version: null, enginesNode: null, source: "node_modules" };
        }
      } catch {
        // Not resolvable via Node resolution
      }
    }
  }

  // 2. Direct local node_modules/<pkg>/package.json fallback (read-only)
  const directPkgPath = path.join(projectDir, "node_modules", ...packageName.split("/"), "package.json");
  const directMeta = tryReadPkgJson(directPkgPath);
  if (directMeta) return directMeta;

  return { resolvable: false, version: null, enginesNode: null, source: null };
}

/**
 * Evaluate Node.js runtime compatibility for an optional npm media provider.
 * @param {string} providerId
 * @param {string | null} versionOrRange
 * @param {string | null} enginesNode
 * @param {string} nodeVersion
 * @returns {{ compatible: boolean | null, reason: string | null }}
 */
function satisfiesSimpleNodeBranch(branch, nodeVersion) {
  const trimmed = branch.trim();
  if (!trimmed) return null;
  const caretMatch = trimmed.match(/^\^\s*v?(\d+)(?:\.(\d+))?(?:\.(\d+))?$/);
  if (caretMatch) {
    const major = Number(caretMatch[1]);
    const minor = Number(caretMatch[2] ?? 0);
    const patch = Number(caretMatch[3] ?? 0);
    const minVer = `${major}.${minor}.${patch}`;
    const maxVer = `${major + 1}.0.0`;
    const geMin = compareSemver(nodeVersion, minVer);
    const ltMax = compareSemver(nodeVersion, maxVer);
    if (geMin !== null && ltMax !== null) {
      return geMin >= 0 && ltMax < 0;
    }
  }
  const geMatch = trimmed.match(/>=\s*v?(\d+)(?:\.(\d+))?(?:\.(\d+))?/);
  if (geMatch) {
    const minNode = `${geMatch[1]}.${geMatch[2] ?? 0}.${geMatch[3] ?? 0}`;
    const cmp = compareSemver(nodeVersion, minNode);
    if (cmp !== null) {
      return cmp >= 0;
    }
  }
  return null;
}

function checkMediaProviderNodeCompat(providerId, versionOrRange, enginesNode, nodeVersion) {
  if (enginesNode) {
    const branches = enginesNode.split("||").map((b) => b.trim()).filter(Boolean);
    const evaluated = branches
      .map((b) => satisfiesSimpleNodeBranch(b, nodeVersion))
      .filter((v) => v !== null);
    if (evaluated.length > 0 && !evaluated.some((ok) => ok === true)) {
      return { compatible: false, reason: `requires Node ${enginesNode}` };
    }
  }

  if (providerId === "sharp" && versionOrRange) {
    const pkgVer = extractSemverTriple(versionOrRange);
    if (pkgVer) {
      const sharpGe034 = compareSemver(pkgVer, "0.34.0");
      const nodeGe2012 = compareSemver(nodeVersion, "20.12.0");
      if (sharpGe034 !== null && sharpGe034 >= 0 && nodeGe2012 !== null && nodeGe2012 < 0) {
        return { compatible: false, reason: "sharp >=0.34 requires Node >=20.12.0" };
      }
    }
  }

  return { compatible: true, reason: null };
}

/**
 * Bounded PATH lookup returning executable path plus EACCES/EPERM blocked signal.
 * @param {string} binaryName
 * @param {Record<string, string | undefined>} env
 * @param {string} platform
 * @returns {{ found: boolean, blocked: boolean, path: string | null }}
 */
function probeBinaryInPath(binaryName, env, platform) {
  const rawPath = env.PATH || env.Path || "";
  if (typeof rawPath !== "string" || rawPath.trim().length === 0) {
    return { found: false, blocked: false, path: null };
  }
  const dirs = rawPath.split(path.delimiter);
  const seen = new Set();
  const extensions = platform === "win32" ? [".exe", ".cmd", ".bat", ""] : [""];
  let sawBlocked = false;

  for (const dir of dirs) {
    if (seen.size >= MAX_PATH_DIRS) break;
    const trimmed = dir.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);

    for (const ext of extensions) {
      const candidate = path.join(trimmed, `${binaryName}${ext}`);
      const probe = probeExecutable(candidate, platform);
      if (probe.ok) {
        return { found: true, blocked: false, path: candidate };
      }
      if (probe.blocked) {
        sawBlocked = true;
      }
    }
  }
  return { found: false, blocked: sawBlocked, path: null };
}

/**
 * Detect optional media processing providers (Section 53 contract).
 * Never auto-installs missing packages or binaries, and never executes untrusted project JS.
 *
 * @param {string} [projectDir]
 * @param {{
 *   env?: Record<string, string | undefined>,
 *   platform?: string,
 *   nodeVersion?: string,
 *   pkgJson?: Record<string, any> | null,
 *   verifyBinaries?: boolean,
 *   probeBinary?: ((binaryPath: string, args: string[], providerId: string) => { ok: boolean, version?: string | null, blocked?: boolean, error?: string }) | null,
 *   timeoutMs?: number,
 * }} [opts]
 * @returns {Array<{
 *   providerId: string,
 *   status: string,
 *   source: string | null,
 *   resolvedVersion: string | null,
 *   runtimeCompatible: boolean | null,
 *   capabilities: string[],
 *   verifiedCapabilities: string[],
 *   limitations: string[],
 * }>}
 */
export function detectOptionalMediaProviders(projectDir = process.cwd(), opts = {}) {
  const resolvedProjectDir = resolveProjectRoot(projectDir);
  const env = opts.env ?? process.env;
  const platform = opts.platform ?? process.platform;
  const nodeVersion = opts.nodeVersion ?? process.version;
  const pkgJson = opts.pkgJson !== undefined ? opts.pkgJson : readProjectPackageJson(resolvedProjectDir);
  const verifyBinaries = opts.verifyBinaries === true;
  const probeBinary = typeof opts.probeBinary === "function" ? opts.probeBinary : null;
  const timeoutMs = typeof opts.timeoutMs === "number" && opts.timeoutMs > 0 ? opts.timeoutMs : 1500;

  const declaredVersions = new Map();
  if (pkgJson) {
    for (const section of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]) {
      const map = pkgJson[section];
      if (map && typeof map === "object" && !Array.isArray(map)) {
        for (const [name, ver] of Object.entries(map)) {
          if (!declaredVersions.has(name)) {
            declaredVersions.set(name, typeof ver === "string" ? ver : null);
          }
        }
      }
    }
  }

  let projectRequire = null;
  try {
    projectRequire = createRequire(path.join(resolvedProjectDir, "package.json"));
  } catch {
    projectRequire = null;
  }

  const results = [];

  for (const spec of OPTIONAL_MEDIA_PROVIDER_SPECS) {
    const capabilities = [...spec.capabilities];

    if (spec.kind === "npm-package" || spec.kind === "framework-native") {
      const declaredRange = declaredVersions.has(spec.packageName) ? declaredVersions.get(spec.packageName) : null;
      const isDeclared = declaredVersions.has(spec.packageName);
      const resolved = resolvePackageMetadataReadOnly(resolvedProjectDir, projectRequire, spec.packageName);

      if (!resolved.resolvable && !isDeclared) {
        results.push({
          providerId: spec.providerId,
          status: MEDIA_PROVIDER_STATUS.NOT_INSTALLED,
          source: null,
          resolvedVersion: null,
          runtimeCompatible: null,
          capabilities,
          verifiedCapabilities: [],
          limitations: [],
        });
        continue;
      }

      const effectiveVersion = resolved.version ?? declaredRange;
      const compat = checkMediaProviderNodeCompat(
        spec.providerId,
        effectiveVersion,
        resolved.enginesNode,
        nodeVersion,
      );

      if (compat.compatible === false) {
        results.push({
          providerId: spec.providerId,
          status: MEDIA_PROVIDER_STATUS.VERSION_INCOMPATIBLE,
          source: resolved.resolvable ? resolved.source : "package.json",
          resolvedVersion: effectiveVersion,
          runtimeCompatible: false,
          capabilities,
          verifiedCapabilities: [],
          limitations: compat.reason ? [compat.reason] : ["node-version-incompatible"],
        });
        continue;
      }

      if (!resolved.resolvable && isDeclared) {
        results.push({
          providerId: spec.providerId,
          status: MEDIA_PROVIDER_STATUS.NOT_INSTALLED,
          source: "package.json",
          resolvedVersion: declaredRange,
          runtimeCompatible: compat.compatible,
          capabilities,
          verifiedCapabilities: [],
          limitations: ["declared-not-installed"],
        });
        continue;
      }

      const sourceLabel = spec.kind === "framework-native" ? `framework:${spec.packageName}` : "node_modules";
      results.push({
        providerId: spec.providerId,
        status: MEDIA_PROVIDER_STATUS.AVAILABLE_UNVERIFIED,
        source: sourceLabel,
        resolvedVersion: resolved.version,
        runtimeCompatible: true,
        capabilities,
        verifiedCapabilities: [],
        limitations: [],
      });
      continue;
    }

    // CLI binary provider
    let foundPath = null;
    let sawBlocked = false;
    for (const binName of spec.binaries) {
      const probe = probeBinaryInPath(binName, env, platform);
      if (probe.found && probe.path) {
        foundPath = probe.path;
        break;
      }
      if (probe.blocked) sawBlocked = true;
    }

    if (!foundPath) {
      results.push({
        providerId: spec.providerId,
        status: sawBlocked ? MEDIA_PROVIDER_STATUS.ENVIRONMENT_BLOCKED : MEDIA_PROVIDER_STATUS.NOT_INSTALLED,
        source: null,
        resolvedVersion: null,
        runtimeCompatible: null,
        capabilities,
        verifiedCapabilities: [],
        limitations: sawBlocked ? ["permission-denied"] : [],
      });
      continue;
    }

    if (verifyBinaries || probeBinary) {
      let probeRes;
      if (probeBinary) {
        probeRes = probeBinary(foundPath, [...spec.versionArgs], spec.providerId);
      } else {
        const sp = spawnSync(foundPath, [...spec.versionArgs], {
          encoding: "utf8",
          timeout: timeoutMs,
          stdio: ["ignore", "pipe", "pipe"],
        });
        if (sp.error) {
          const code = sp.error.code || "SPAWN_ERROR";
          probeRes = {
            ok: false,
            blocked: code === "EACCES" || code === "EPERM" || code === "ETIMEDOUT",
            error: code,
          };
        } else if (sp.status === 0) {
          const out = `${sp.stdout || ""}\n${sp.stderr || ""}`;
          const ver = extractSemverTriple(out);
          probeRes = { ok: true, version: ver };
        } else {
          probeRes = { ok: false, blocked: false, error: `exit-${sp.status}` };
        }
      }

      if (probeRes?.ok) {
        results.push({
          providerId: spec.providerId,
          status: MEDIA_PROVIDER_STATUS.AVAILABLE_VERIFIED,
          source: "PATH",
          resolvedVersion: probeRes.version ?? null,
          runtimeCompatible: true,
          capabilities,
          verifiedCapabilities: [...capabilities],
          limitations: [],
        });
      } else if (probeRes?.blocked) {
        results.push({
          providerId: spec.providerId,
          status: MEDIA_PROVIDER_STATUS.ENVIRONMENT_BLOCKED,
          source: "PATH",
          resolvedVersion: null,
          runtimeCompatible: null,
          capabilities,
          verifiedCapabilities: [],
          limitations: [probeRes.error || "probe-blocked"],
        });
      } else {
        results.push({
          providerId: spec.providerId,
          status: MEDIA_PROVIDER_STATUS.AVAILABLE_UNVERIFIED,
          source: "PATH",
          resolvedVersion: null,
          runtimeCompatible: null,
          capabilities,
          verifiedCapabilities: [],
          limitations: [probeRes?.error || "probe-failed"],
        });
      }
      continue;
    }

    results.push({
      providerId: spec.providerId,
      status: MEDIA_PROVIDER_STATUS.AVAILABLE_UNVERIFIED,
      source: "PATH",
      resolvedVersion: null,
      runtimeCompatible: true,
      capabilities,
      verifiedCapabilities: [],
      limitations: [],
    });
  }

  return results;
}


/**
 * Build host capability map defaulting all 10 capabilities to UNKNOWN unless
 * explicitly declared via FORMFORGE_HOST_CAPABILITIES JSON env var.
 * @param {Record<string, string | undefined>} env
 * @param {string[]} warnings
 */
export function detectHostCapabilities(env = process.env, warnings = []) {
  const capabilities = {};
  for (const key of HOST_CAPABILITY_KEYS) {
    capabilities[key] = {
      status: CAPABILITY_STATUS.UNKNOWN,
      source: "not-declared",
      verified: false,
    };
  }

  const raw = env.FORMFORGE_HOST_CAPABILITIES;
  if (typeof raw !== "string" || raw.trim().length === 0) {
    return capabilities;
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    warnings.push(`Ignoring invalid FORMFORGE_HOST_CAPABILITIES JSON: ${msg}`);
    return capabilities;
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    warnings.push("Ignoring FORMFORGE_HOST_CAPABILITIES: expected a JSON object.");
    return capabilities;
  }

  for (const key of HOST_CAPABILITY_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(parsed, key)) continue;
    const val = parsed[key];

    if (typeof val === "boolean") {
      capabilities[key] = {
        status: val ? CAPABILITY_STATUS.AVAILABLE : CAPABILITY_STATUS.UNSUPPORTED,
        source: "env:FORMFORGE_HOST_CAPABILITIES",
        verified: false,
      };
    } else if (typeof val === "string") {
      const normalized = val.trim().toUpperCase();
      if (ALLOWED_STATUS_SET.has(normalized)) {
        capabilities[key] = {
          status: normalized,
          source: "env:FORMFORGE_HOST_CAPABILITIES",
          verified: false,
        };
      } else {
        warnings.push(`Invalid status "${val}" for host capability "${key}"; kept UNKNOWN.`);
      }
    } else if (val && typeof val === "object" && !Array.isArray(val)) {
      const rawStatus = typeof val.status === "string" ? val.status.trim().toUpperCase() : "";
      if (!ALLOWED_STATUS_SET.has(rawStatus)) {
        warnings.push(`Invalid status object for host capability "${key}"; kept UNKNOWN.`);
        continue;
      }
      capabilities[key] = {
        status: rawStatus,
        source:
          typeof val.source === "string" && val.source.trim().length > 0
            ? val.source.trim()
            : "env:FORMFORGE_HOST_CAPABILITIES",
        verified: val.verified === true,
      };
    } else {
      warnings.push(`Unsupported value type for host capability "${key}"; kept UNKNOWN.`);
    }
  }

  return capabilities;
}

/**
 * Perform a bounded ephemeral loopback TCP bind test on 127.0.0.1:0 and close immediately.
 * Never makes external network requests.
 * @returns {Promise<"AVAILABLE" | "ENVIRONMENT_BLOCKED">}
 */
function testLoopbackBind() {
  return new Promise((resolve) => {
    let settled = false;
    const server = net.createServer();

    const finish = (status) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        server.close();
      } catch {
        // Ignore close errors on unstarted server
      }
      resolve(status);
    };

    const timer = setTimeout(() => {
      finish(CAPABILITY_STATUS.ENVIRONMENT_BLOCKED);
    }, LOOPBACK_TIMEOUT_MS);
    if (typeof timer.unref === "function") {
      timer.unref();
    }

    server.once("error", () => {
      finish(CAPABILITY_STATUS.ENVIRONMENT_BLOCKED);
    });

    server.once("listening", () => {
      server.close(() => {
        finish(CAPABILITY_STATUS.AVAILABLE);
      });
    });

    try {
      server.listen({ host: "127.0.0.1", port: 0, exclusive: true });
    } catch {
      finish(CAPABILITY_STATUS.ENVIRONMENT_BLOCKED);
    }
  });
}

/**
 * Run read-only environment and host compatibility diagnostics.
 *
 * @param {{
 *   projectDir?: string,
 *   checkLoopback?: boolean,
 *   env?: Record<string, string | undefined>,
 *   platform?: string,
 *   nodeVersion?: string,
 *   skillRoot?: string,
 * }} [options]
 * @returns {Promise<Record<string, unknown>>}
 */
export async function runDoctor({
  projectDir = process.cwd(),
  checkLoopback = false,
  env = process.env,
  platform = process.platform,
  nodeVersion = process.version,
  skillRoot = SKILL_ROOT,
} = {}) {
  const warnings = [];
  const resolvedProjectDir = resolveProjectRoot(projectDir);
  const runtimePaths = getRuntimePaths(resolvedProjectDir);
  const providersPolicy = loadProvidersPolicy(skillRoot);

  const semverCmp = compareSemver(nodeVersion, MINIMUM_NODE_VERSION);
  const nodeCompatible = semverCmp !== null && semverCmp >= 0;

  const nativeApis = {
    "node:crypto": hasBuiltinModule("node:crypto"),
    "node:fs": hasBuiltinModule("node:fs"),
    "node:test": hasBuiltinModule("node:test"),
    fetch: typeof globalThis.fetch === "function",
  };

  const skillBundle = checkSkillBundleIntegrity(skillRoot);
  const pkgJson = readProjectPackageJson(resolvedProjectDir);
  const packageManager = detectPackageManager(resolvedProjectDir, pkgJson);
  const browser = detectBrowser({ env, platform, providersPolicy, warnings });
  const optionalDependencies = detectOptionalDependencies({
    projectDir: resolvedProjectDir,
    pkgJson,
    env,
    platform,
  });
  const optionalMediaProviders = detectOptionalMediaProviders(resolvedProjectDir, {
    env,
    platform,
    nodeVersion,
    pkgJson,
  });
  const hostCapabilities = detectHostCapabilities(env, warnings);

  const declaredHostProvider =
    typeof env.FORMFORGE_HOST_PROVIDER === "string" && env.FORMFORGE_HOST_PROVIDER.trim().length > 0
      ? env.FORMFORGE_HOST_PROVIDER.trim().toLowerCase()
      : null;

  const knownHosts = providersPolicy?.hosts ? Object.keys(providersPolicy.hosts) : [];
  const hostProvider = {
    declared: declaredHostProvider,
    recognized: declaredHostProvider ? knownHosts.includes(declaredHostProvider) : false,
    registryLoaded: providersPolicy !== null,
  };

  const network = {
    localServerBind: checkLoopback ? await testLoopbackBind() : "NOT_TESTED",
    localHttpConnectivity: "NOT_TESTED",
    browserNavigation: CAPABILITY_STATUS.UNKNOWN,
  };

  const mandatoryOk =
    nodeCompatible &&
    nativeApis["node:crypto"] &&
    nativeApis["node:fs"] &&
    skillBundle.intact;

  return {
    mandatoryOk,
    runtime: {
      nodeVersion,
      minimumRequired: MINIMUM_NODE_VERSION,
      compatible: nodeCompatible,
      platform,
      arch: process.arch,
      cwd: process.cwd(),
      skillRoot,
      projectDir: resolvedProjectDir,
      runtimeStatePath: runtimePaths.root,
      nativeApis,
      skillBundle,
    },
    packageManager,
    browser,
    optionalDependencies,
    optionalMediaProviders,
    hostProvider,
    hostCapabilities,
    network,
    commands: { ...ALPHA6_COMMAND_AVAILABILITY },
    commandOperations: {
      verify: { ...ALPHA6_COMMAND_OPERATIONS.verify },
      handoff: { ...ALPHA6_COMMAND_OPERATIONS.handoff },
      plannedMilestoneForUnavailableOps: ALPHA6_COMMAND_OPERATIONS.plannedMilestoneForUnavailableOps,
    },
    warnings,
  };
}

/**
 * CLI command handler for `ff doctor`.
 *
 * Options:
 *   --project <dir>       Optional target project directory (default: process.cwd())
 *   --check-loopback      Perform bounded 127.0.0.1:0 bind test (default: false)
 *   --json                Emit Envelope v1.1.0 JSON (default: true)
 *
 * Exit codes:
 *   0 = diagnosis completed (even if optional browser/deps are missing)
 *   2 = invalid arguments or nonexistent --project directory
 *   3 = mandatory runtime prerequisite failed
 *   4 = internal error
 *
 * @param {string[]} argv
 * @param {{
 *   env?: Record<string, string | undefined>,
 *   platform?: string,
 *   nodeVersion?: string,
 *   skillRoot?: string,
 * }} [runtimeOverrides]
 * @returns {Promise<{ envelope: Record<string, unknown>, exitCode: number }>}
 */
export async function runDoctorCommand(argv = [], runtimeOverrides = {}) {
  const timer = createTimer();

  try {
    const parsed = parseArgs(argv, {
      options: {
        project: { type: "string" },
        "check-loopback": { type: "boolean", default: false },
        json: { type: "boolean", default: true },
      },
      positionals: { min: 0, max: 0 },
    });

    const projectArg = parsed.options.project;
    let targetProjectDir = process.cwd();

    if (projectArg !== undefined) {
      if (typeof projectArg !== "string" || projectArg.trim().length === 0) {
        const envelope = buildErrorEnvelope({
          command: "doctor",
          code: "BAD_ARGS",
          message: "Flag --project must be a non-empty directory path",
          exitCode: EXIT_CODES.BAD_ARGS,
          durationMs: timer.elapsedMs(),
          details: { flag: "--project", received: projectArg },
        });
        return { envelope, exitCode: EXIT_CODES.BAD_ARGS };
      }

      const resolved = resolveProjectRoot(projectArg);
      let stat;
      try {
        stat = fs.statSync(resolved);
      } catch {
        const envelope = buildErrorEnvelope({
          command: "doctor",
          code: "BAD_ARGS",
          message: `Project directory does not exist: ${projectArg}`,
          exitCode: EXIT_CODES.BAD_ARGS,
          durationMs: timer.elapsedMs(),
          details: { flag: "--project", projectDir: projectArg, resolvedPath: resolved },
        });
        return { envelope, exitCode: EXIT_CODES.BAD_ARGS };
      }

      if (!stat.isDirectory()) {
        const envelope = buildErrorEnvelope({
          command: "doctor",
          code: "BAD_ARGS",
          message: `Project path is not a directory: ${projectArg}`,
          exitCode: EXIT_CODES.BAD_ARGS,
          durationMs: timer.elapsedMs(),
          details: { flag: "--project", projectDir: projectArg, resolvedPath: resolved },
        });
        return { envelope, exitCode: EXIT_CODES.BAD_ARGS };
      }

      targetProjectDir = resolved;
    }

    const report = await runDoctor({
      projectDir: targetProjectDir,
      checkLoopback: Boolean(parsed.options["check-loopback"]),
      env: runtimeOverrides.env ?? process.env,
      platform: runtimeOverrides.platform ?? process.platform,
      nodeVersion: runtimeOverrides.nodeVersion ?? process.version,
      skillRoot: runtimeOverrides.skillRoot ?? SKILL_ROOT,
    });

    const { warnings: reportWarnings, ...rawReportData } = report;
    // Keep doctor strictly read-only (<= 4096B so buildEnvelope never writes .formforge/artifacts/)
    const reportData = { ...rawReportData };
    if (
      Array.isArray(reportData.optionalMediaProviders) &&
      Buffer.byteLength(JSON.stringify(reportData), "utf8") > 4096
    ) {
      reportData.optionalMediaProviders = reportData.optionalMediaProviders.map((p) => ({
        providerId: p.providerId,
        status: p.status,
        ...(p.runtimeCompatible === false ? { runtimeCompatible: false } : {}),
      }));
    }
    if (
      reportData.hostCapabilities &&
      Buffer.byteLength(JSON.stringify(reportData), "utf8") > 4096
    ) {
      const compactedCaps = {};
      for (const [k, v] of Object.entries(reportData.hostCapabilities)) {
        compactedCaps[k] =
          v && v.status === CAPABILITY_STATUS.UNKNOWN && v.source === "not-declared" && !v.verified
            ? { status: v.status }
            : v;
      }
      reportData.hostCapabilities = compactedCaps;
    }
    const warnings = Array.isArray(reportWarnings) ? reportWarnings : [];
    const exitCode = report.mandatoryOk ? EXIT_CODES.OK : EXIT_CODES.BLOCKED;
    const ok = exitCode === EXIT_CODES.OK;

    const envelope = await buildEnvelope({
      command: "doctor",
      ok,
      exitCode,
      durationMs: timer.elapsedMs(),
      data: reportData,
      warnings,
      projectDir: targetProjectDir,
    });

    return { envelope, exitCode };
  } catch (err) {
    if (err instanceof ArgParseError) {
      const envelope = buildErrorEnvelope({
        command: "doctor",
        code: err.code,
        message: err.message,
        exitCode: EXIT_CODES.BAD_ARGS,
        durationMs: timer.elapsedMs(),
        details: err.details,
      });
      return { envelope, exitCode: EXIT_CODES.BAD_ARGS };
    }

    const message = err instanceof Error ? err.message : String(err);
    const envelope = buildErrorEnvelope({
      command: "doctor",
      code: "INTERNAL_ERROR",
      message,
      exitCode: EXIT_CODES.INTERNAL_ERROR,
      durationMs: timer.elapsedMs(),
      details: {
        errorName: err instanceof Error ? err.name : typeof err,
      },
    });
    return { envelope, exitCode: EXIT_CODES.INTERNAL_ERROR };
  }
}
