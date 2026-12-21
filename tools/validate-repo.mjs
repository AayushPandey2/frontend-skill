#!/usr/bin/env node
/**
 * Milestone-aware repository validator for Formforge v6.0.0-rc.1.
 *
 * - Node.js >=18.18.0 compatible (uses fileURLToPath, zero import.meta.dirname).
 * - Covers Architecture (41 canonical runtime modules across 10 domains), Migration,
 *   Portability, References (15 guides), Policy/Schemas, Distribution, and Envelope v1.1.0.
 * - Prints machine-readable JSON summary and exits 1 if errors.length > 0.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { EXCLUDED_REL_PATHS, EXCLUDED_REL_PREFIXES } from "./build-distribution.mjs";

const TOOL_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TOOL_DIR, "..");
const SKILL_ROOT = path.join(REPO_ROOT, "skills/formforge");

const MILESTONE = "v6.0.0-rc.1";
const EXPECTED_VERSION = "6.0.0-rc.1";

const CORE_MODULES = [
  "skills/formforge/scripts/lib/core/paths.mjs",
  "skills/formforge/scripts/lib/core/io.mjs",
  "skills/formforge/scripts/lib/core/contract.mjs",
  "skills/formforge/scripts/lib/core/args.mjs",
  "skills/formforge/scripts/lib/core/schema.mjs",
  "skills/formforge/scripts/lib/core/errors.mjs",
];

const ALPHA2_MODULES = [
  "skills/formforge/scripts/lib/doctor/env-check.mjs",
  "skills/formforge/scripts/lib/route/project-inspector.mjs",
  "skills/formforge/scripts/lib/route/classifier.mjs",
  "skills/formforge/scripts/lib/extract/design-doc.mjs",
];

const ALPHA3_MODULES = [
  "skills/formforge/scripts/lib/direction/diverger.mjs",
  "skills/formforge/scripts/lib/direction/composer.mjs",
  "skills/formforge/scripts/lib/tokens/oklch.mjs",
  "skills/formforge/scripts/lib/tokens/contrast.mjs",
  "skills/formforge/scripts/lib/tokens/typography.mjs",
  "skills/formforge/scripts/lib/tokens/history.mjs",
  "skills/formforge/scripts/lib/tokens/dtcg.mjs",
  "skills/formforge/scripts/lib/discover/local-bm25.mjs",
  "skills/formforge/scripts/lib/discover/live-fetch.mjs",
  "skills/formforge/scripts/lib/discover/principle-record.mjs",
];

const ALPHA4_MODULES = [
  "skills/formforge/scripts/lib/assets/magic-bytes.mjs",
  "skills/formforge/scripts/lib/assets/license-gate.mjs",
  "skills/formforge/scripts/lib/assets/media-audit.mjs",
];

const ALPHA5_MODULES = [
  "skills/formforge/scripts/lib/verify/backend.mjs",
  "skills/formforge/scripts/lib/verify/probe-v3.mjs",
  "skills/formforge/scripts/lib/verify/a11y.mjs",
  "skills/formforge/scripts/lib/verify/fonts-cdp.mjs",
  "skills/formforge/scripts/lib/verify/perf.mjs",
  "skills/formforge/scripts/lib/verify/ruv.mjs",
  "skills/formforge/scripts/lib/verify/substance.mjs",
  "skills/formforge/scripts/lib/verify/copy-lint.mjs",
  "skills/formforge/scripts/lib/verify/sarif.mjs",
];

const ALPHA6_ZERO_DEP_MODULES = [
  "skills/formforge/scripts/lib/verify/contact-sheet.mjs",
  "skills/formforge/scripts/lib/handoff/locks.mjs",
  "skills/formforge/scripts/lib/handoff/protect.mjs",
];

const ALPHA6_MODULES = [
  ...ALPHA6_ZERO_DEP_MODULES,
  "skills/formforge/scripts/lib/handoff/recovery.mjs",
];

const ALPHA7_ZERO_DEP_MODULES = [
  "skills/formforge/scripts/lib/handoff/state-machine.mjs",
  "skills/formforge/scripts/lib/handoff/queue.mjs",
  "skills/formforge/scripts/lib/handoff/budget.mjs",
  "skills/formforge/scripts/lib/handoff/controller.mjs",
  "skills/formforge/scripts/lib/handoff/session.mjs",
];

const ZERO_DEP_MODULES = [...CORE_MODULES, ...ALPHA2_MODULES, ...ALPHA3_MODULES, ...ALPHA4_MODULES, ...ALPHA6_ZERO_DEP_MODULES, ...ALPHA7_ZERO_DEP_MODULES];
const CANONICAL_MODULES = [...CORE_MODULES, ...ALPHA2_MODULES, ...ALPHA3_MODULES, ...ALPHA4_MODULES, ...ALPHA5_MODULES, ...ALPHA6_MODULES, ...ALPHA7_ZERO_DEP_MODULES];

const CANONICAL_15_REFERENCES = [
  "references/INDEX.md",
  "references/registers/persuasive-marketing.md",
  "references/registers/operational-dense.md",
  "references/registers/editorial-read.md",
  "references/registers/expressive-showcase.md",
  "references/registers/transactional-commerce.md",
  "references/craft/visual-system.md",
  "references/craft/interaction-motion.md",
  "references/craft/engineering-quality.md",
  "references/workflows/build.md",
  "references/workflows/redesign.md",
  "references/workflows/refine-verbs.md",
  "references/workflows/audit.md",
  "references/runtime/runtime-contract.md",
  "references/runtime/builder-critic.md",
];

const IMPLEMENTED_COMMANDS = ["doctor", "route", "extract", "direction", "tokens", "discover", "assets", "verify", "handoff"];
const UNAVAILABLE_COMMANDS = [];
const EXPECTED_COMMANDS = [...IMPLEMENTED_COMMANDS, ...UNAVAILABLE_COMMANDS];

const VERIFIED_DELETIONS = [
  "adapters",
  "skills/formforge/package-lock.json",
  "skills/formforge/assets/templates",
  "skills/formforge/assets/kit",
  "skills/formforge/assets/catalog/indexes",
  "skills/formforge/scripts/lib/audit",
  "skills/formforge/scripts/lib/browser",
  "tools/migrate.mjs",
  "tools/seed-v5-catalog.mjs",
  "skills/formforge/assets/catalog/gallery.html",
  "skills/formforge/references/commands",
  "skills/formforge/references/roadmaps",
  "skills/formforge/references/roles",
];

const OBSOLETE_ROOT_DIRS = ["engine", "policy", "kit", "catalog"];
const OBSOLETE_SKILL_PATHS = ["commands", "knowledge", "roadmaps", "runtime", "scripts/inspect.js"];

const errors = [];
const warnings = [];
let checksPassed = 0;
let checksFailed = 0;
let checksBlocked = 0;
let deferredMigrations = 0;

function check(cond, msg) {
  if (cond) {
    checksPassed += 1;
  } else {
    checksFailed += 1;
    errors.push(msg);
  }
}

/**
 * Strip JS comments and string/template literals so executable identifier scans
 * (such as import.meta.dirname) do not trigger on comments, strings, or test fixtures.
 */
function stripCommentsAndStrings(src) {
  let out = "";
  let i = 0;
  const len = src.length;
  while (i < len) {
    const ch = src[i];
    const next = src[i + 1];

    if (ch === "/" && next === "/") {
      i += 2;
      while (i < len && src[i] !== "\n") i += 1;
      continue;
    }
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < len && !(src[i] === "*" && src[i + 1] === "/")) i += 1;
      i += 2;
      out += " ";
      continue;
    }
    if (ch === "'" || ch === '"') {
      const quote = ch;
      i += 1;
      while (i < len && src[i] !== quote) {
        if (src[i] === "\\") i += 2;
        else i += 1;
      }
      i += 1;
      out += '""';
      continue;
    }
    if (ch === "`") {
      i += 1;
      while (i < len && src[i] !== "`") {
        if (src[i] === "\\") i += 2;
        else i += 1;
      }
      i += 1;
      out += '""';
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

function collectFilesByExt(dir, ext, ignoreDirs = new Set(["node_modules", ".git", "dist", ".formforge"])) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir).sort()) {
    if (ignoreDirs.has(name)) continue;
    const full = path.join(dir, name);
    const st = fs.lstatSync(full);
    if (st.isSymbolicLink()) continue;
    if (st.isDirectory()) {
      out.push(...collectFilesByExt(full, ext, ignoreDirs));
    } else if (st.isFile() && name.endsWith(ext)) {
      out.push(full);
    }
  }
  return out;
}

// ============================================================================
// 1. ARCHITECTURE CHECKS
// ============================================================================
const rootForwarderPath = path.join(REPO_ROOT, "scripts/formforge.mjs");
const portableCliPath = path.join(SKILL_ROOT, "scripts/ff.mjs");
const envelopeSchemaPath = path.join(SKILL_ROOT, "assets/schemas/tool-envelope.schema.json");
const directionSchemaPath = path.join(SKILL_ROOT, "assets/schemas/design-direction.schema.json");
const principleSchemaPath = path.join(SKILL_ROOT, "assets/schemas/design-principle.schema.json");
const visualManifestSchemaPath = path.join(SKILL_ROOT, "assets/schemas/visual-manifest.schema.json");
const issueSchemaPath = path.join(SKILL_ROOT, "assets/schemas/issue.schema.json");
const executionStateSchemaPath = path.join(SKILL_ROOT, "assets/schemas/execution-state.schema.json");
const handoffMessageSchemaPath = path.join(SKILL_ROOT, "assets/schemas/handoff-message.schema.json");
const providersPolicyPath = path.join(SKILL_ROOT, "assets/policy/providers.json");
const routingPolicyPath = path.join(SKILL_ROOT, "assets/policy/routing.json");
const sourceRegistryPath = path.join(SKILL_ROOT, "assets/policy/source-registry.json");
const licensePolicyPath = path.join(SKILL_ROOT, "assets/policy/license-policy.json");
const qualityGatesPolicyPath = path.join(SKILL_ROOT, "assets/policy/quality-gates.json");
const componentTaxonomyPath = path.join(SKILL_ROOT, "assets/catalog/component-taxonomy.json");

check(fs.existsSync(rootForwarderPath), "Missing root CLI forwarder: scripts/formforge.mjs");
check(fs.existsSync(portableCliPath), "Missing portable CLI entrypoint: skills/formforge/scripts/ff.mjs");
check(fs.existsSync(envelopeSchemaPath), "Missing envelope schema: skills/formforge/assets/schemas/tool-envelope.schema.json");
check(fs.existsSync(directionSchemaPath), "Missing direction schema: skills/formforge/assets/schemas/design-direction.schema.json");
check(fs.existsSync(principleSchemaPath), "Missing principle schema: skills/formforge/assets/schemas/design-principle.schema.json");
check(fs.existsSync(visualManifestSchemaPath), "Missing visual manifest schema: skills/formforge/assets/schemas/visual-manifest.schema.json");
check(fs.existsSync(issueSchemaPath), "Missing issue schema: skills/formforge/assets/schemas/issue.schema.json");
check(fs.existsSync(executionStateSchemaPath), "Missing execution state schema: skills/formforge/assets/schemas/execution-state.schema.json");
check(fs.existsSync(handoffMessageSchemaPath), "Missing handoff message schema: skills/formforge/assets/schemas/handoff-message.schema.json");
check(fs.existsSync(providersPolicyPath), "Missing providers policy: skills/formforge/assets/policy/providers.json");
check(fs.existsSync(routingPolicyPath), "Missing routing policy: skills/formforge/assets/policy/routing.json");
check(fs.existsSync(sourceRegistryPath), "Missing source registry: skills/formforge/assets/policy/source-registry.json");
check(fs.existsSync(licensePolicyPath), "Missing license policy: skills/formforge/assets/policy/license-policy.json");
check(fs.existsSync(qualityGatesPolicyPath), "Missing quality gates policy: skills/formforge/assets/policy/quality-gates.json");
check(fs.existsSync(componentTaxonomyPath), "Missing component taxonomy: skills/formforge/assets/catalog/component-taxonomy.json");

check(CANONICAL_MODULES.length === 41, `Expected 41 canonical runtime modules across 10 domains, configured ${CANONICAL_MODULES.length}`);
for (const modRel of CANONICAL_MODULES) {
  check(fs.existsSync(path.join(REPO_ROOT, modRel)), `Missing required canonical module: ${modRel}`);
}

// Verify CLI exports and 9 registered commands (all 9 IMPLEMENTED)
let ffMod = null;
try {
  ffMod = await import(pathToFileURL(portableCliPath).href);
  check(ffMod.CLI_VERSION === EXPECTED_VERSION, `ff.mjs CLI_VERSION expected ${EXPECTED_VERSION}, got ${ffMod.CLI_VERSION}`);
  const regKeys = Object.keys(ffMod.COMMAND_REGISTRY || {});
  check(
    regKeys.length === EXPECTED_COMMANDS.length && EXPECTED_COMMANDS.every((c) => regKeys.includes(c)),
    `Expected exactly 9 registered commands (${EXPECTED_COMMANDS.join(", ")}), got (${regKeys.join(", ")})`,
  );
  check(typeof ffMod.runCli === "function", "ff.mjs must export runCli function");

  for (const cmd of IMPLEMENTED_COMMANDS) {
    const entry = ffMod.COMMAND_REGISTRY?.[cmd];
    check(
      entry?.availability === "IMPLEMENTED" && typeof entry?.loader === "function",
      `Command "${cmd}" must be IMPLEMENTED with a lazy loader function in ${MILESTONE}`,
    );
  }
  for (const cmd of UNAVAILABLE_COMMANDS) {
    const entry = ffMod.COMMAND_REGISTRY?.[cmd];
    check(
      entry?.availability === "UNAVAILABLE_IN_MILESTONE",
      `Command "${cmd}" must be UNAVAILABLE_IN_MILESTONE in ${MILESTONE}, got ${entry?.availability}`,
    );
  }
} catch (err) {
  check(false, `Failed to import skills/formforge/scripts/ff.mjs: ${err.message}`);
}

// All non-browser canonical modules + ff.mjs import graph: acyclic, inside SKILL_ROOT, zero third-party deps
const zeroDepFiles = [
  portableCliPath,
  ...ZERO_DEP_MODULES.map((m) => path.join(REPO_ROOT, m)),
].filter((p) => fs.existsSync(p));

const canonicalGraph = new Map();
for (const filePath of zeroDepFiles) {
  const src = fs.readFileSync(filePath, "utf8");
  const noComments = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const deps = [];
  for (const m of noComments.matchAll(/(?:import|export)\s+[^'"]*from\s+["']([^"']+)["']|import\s*\(\s*["']([^"']+)["']\s*\)/g)) {
    const spec = m[1] || m[2];
    if (spec.startsWith("node:")) continue;
    if (spec.startsWith(".")) {
      const resolved = path.resolve(path.dirname(filePath), spec);
      const insideSkill = resolved.startsWith(SKILL_ROOT + path.sep);
      check(insideSkill, `Canonical import escapes SKILL_ROOT: ${path.relative(REPO_ROOT, filePath)} -> ${spec}`);
      check(fs.existsSync(resolved), `Broken canonical relative import: ${path.relative(REPO_ROOT, filePath)} -> ${spec}`);
      if (insideSkill && fs.existsSync(resolved) && resolved.endsWith(".mjs")) {
        deps.push(resolved);
      }
    } else {
      check(false, `Forbidden third-party import in zero-dep module (${path.relative(REPO_ROOT, filePath)}): ${spec}`);
    }
  }
  canonicalGraph.set(filePath, deps);
}

// Packaged runtime scripts import isolation and cycle detection across skills/formforge/scripts
const allRuntimeScripts = collectFilesByExt(path.join(SKILL_ROOT, "scripts"), ".mjs").filter((filePath) => {
  const relToSkill = path.relative(SKILL_ROOT, filePath).split(path.sep).join("/");
  if (EXCLUDED_REL_PATHS.has(relToSkill)) return false;
  if (EXCLUDED_REL_PREFIXES.some((p) => relToSkill.startsWith(p))) return false;
  return true;
});
const runtimeGraph = new Map();
for (const filePath of allRuntimeScripts) {
  const relFile = path.relative(REPO_ROOT, filePath).split(path.sep).join("/");
  const src = fs.readFileSync(filePath, "utf8");
  const noComments = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const deps = [];
  for (const m of noComments.matchAll(/(?:import|export)\s+[^'"]*from\s+["']([^"']+)["']|import\s*\(\s*["']([^"']+)["']\s*\)/g)) {
    const spec = m[1] || m[2];
    if (spec.startsWith("node:")) continue;
    if (spec.startsWith(".")) {
      const resolved = path.resolve(path.dirname(filePath), spec);
      check(
        resolved.startsWith(SKILL_ROOT + path.sep),
        `Runtime import escapes SKILL_ROOT: ${relFile} -> ${spec}`,
      );
      check(
        fs.existsSync(resolved),
        `Broken runtime relative import: ${relFile} -> ${spec}`,
      );
      if (fs.existsSync(resolved) && resolved.endsWith(".mjs")) {
        deps.push(resolved);
      }
    } else {
      const isOptionalBrowserImport =
        relFile.startsWith("skills/formforge/scripts/lib/verify/") &&
        (spec === "playwright-core" || spec === "playwright" || spec === "axe-core");
      check(
        isOptionalBrowserImport,
        `Forbidden bare third-party import in runtime script (${relFile}): ${spec}`,
      );
    }
  }
  runtimeGraph.set(filePath, deps);
}

function checkAcyclic(graph, label) {
  const visiting = new Set();
  const visited = new Set();
  let cycleFound = false;

  function dfs(node, trail) {
    if (visiting.has(node)) {
      cycleFound = true;
      const start = trail.indexOf(node);
      const chain = trail.slice(start).concat(node).map((p) => path.relative(SKILL_ROOT, p)).join(" -> ");
      check(false, `Circular ESM import detected (${label}): ${chain}`);
      return;
    }
    if (visited.has(node)) return;
    visiting.add(node);
    for (const dep of graph.get(node) || []) {
      dfs(dep, [...trail, node]);
    }
    visiting.delete(node);
    visited.add(node);
  }

  for (const node of graph.keys()) {
    dfs(node, []);
  }
  if (!cycleFound) {
    check(true, `${label} import graph is acyclic`);
  }
}

checkAcyclic(canonicalGraph, "canonical-zero-dep");
checkAcyclic(runtimeGraph, "runtime");

// ============================================================================
// 2. PORTABILITY CHECKS
// ============================================================================
const allMjsFiles = collectFilesByExt(REPO_ROOT, ".mjs");
const dirnameViolations = [];
for (const filePath of allMjsFiles) {
  const raw = fs.readFileSync(filePath, "utf8");
  const codeOnly = stripCommentsAndStrings(raw);
  if (/\bimport\s*\.\s*meta\s*\.\s*dirname\b/.test(codeOnly)) {
    dirnameViolations.push(path.relative(REPO_ROOT, filePath));
  }
}
check(
  dirnameViolations.length === 0,
  `Executable import.meta.dirname found (breaks Node 18.18+): ${dirnameViolations.join(", ")}`,
);

// Root package.json checks
const rootPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
check(rootPkg.version === EXPECTED_VERSION, `Root package.json version must be ${EXPECTED_VERSION}, got ${rootPkg.version}`);
check(rootPkg.engines?.node === ">=18.18.0", `Root package.json engines.node must be ">=18.18.0", got ${rootPkg.engines?.node}`);
for (const scriptKey of [
  "validate",
  "test",
  "test:alpha1",
  "test:alpha2",
  "test:alpha3",
  "test:alpha4",
  "test:alpha5",
  "test:alpha6",
  "test:alpha7",
  "test:beta1",
  "smoke:install",
  "build:distribution",
]) {
  check(Boolean(rootPkg.scripts?.[scriptKey]), `Missing required root package.json script: '${scriptKey}'`);
}

// Skill package.json checks
const skillPkg = JSON.parse(fs.readFileSync(path.join(SKILL_ROOT, "package.json"), "utf8"));
check(skillPkg.name === "formforge-skill", `Skill package.json name must be "formforge-skill", got ${skillPkg.name}`);
check(skillPkg.version === EXPECTED_VERSION, `Skill package.json version must be ${EXPECTED_VERSION}, got ${skillPkg.version}`);
check(skillPkg.type === "module", `Skill package.json type must be "module", got ${skillPkg.type}`);
check(skillPkg.engines?.node === ">=18.18.0", `Skill package.json engines.node must be ">=18.18.0", got ${skillPkg.engines?.node}`);
check(
  skillPkg.dependencies !== undefined &&
    typeof skillPkg.dependencies === "object" &&
    !Array.isArray(skillPkg.dependencies) &&
    Object.keys(skillPkg.dependencies).length === 0,
  `Skill package.json must have dependencies: {} (zero third-party deps)`,
);
check(skillPkg.bin?.formforge === "./scripts/ff.mjs", `Skill package.json bin.formforge must point to "./scripts/ff.mjs"`);
check(skillPkg.bin?.ff === "./scripts/ff.mjs", `Skill package.json bin.ff must point to "./scripts/ff.mjs"`);
check(!Object.prototype.hasOwnProperty.call(skillPkg, "optionalPeerDependencies"), "Skill package.json must NOT use non-standard optionalPeerDependencies");
check(
  skillPkg.peerDependencies?.["playwright-core"] === ">=1.40.0" &&
    skillPkg.peerDependencies?.["axe-core"] === ">=4.8.0" &&
    skillPkg.peerDependenciesMeta?.["playwright-core"]?.optional === true &&
    skillPkg.peerDependenciesMeta?.["axe-core"]?.optional === true,
  "Skill package.json must declare optional playwright-core and axe-core via peerDependencies + peerDependenciesMeta",
);

// SKILL.md <= 60 lines and <= 650 estimated tokens
const skillMdPath = path.join(SKILL_ROOT, "SKILL.md");
check(fs.existsSync(skillMdPath), "Missing skills/formforge/SKILL.md");
if (fs.existsSync(skillMdPath)) {
  const skillText = fs.readFileSync(skillMdPath, "utf8");
  const skillLines = skillText.trimEnd().split(/\r?\n/).length;
  check(skillLines <= 60, `skills/formforge/SKILL.md has ${skillLines} lines (max 60)`);
  try {
    const { estimateTokens } = await import(
      pathToFileURL(path.join(SKILL_ROOT, "scripts/lib/route/classifier.mjs")).href
    );
    const est = estimateTokens(skillText).estimatedTokens;
    check(est <= 650, `skills/formforge/SKILL.md has ${est} estimated tokens (max 650)`);
  } catch (err) {
    check(false, `Failed to estimate SKILL.md tokens via classifier.mjs: ${err.message}`);
  }
}

// ============================================================================
// 3. MIGRATION CHECKS
// ============================================================================
for (const delRel of VERIFIED_DELETIONS) {
  check(!fs.existsSync(path.join(REPO_ROOT, delRel)), `Verified deletion still exists: ${delRel}`);
}
for (const obsRoot of OBSOLETE_ROOT_DIRS) {
  check(!fs.existsSync(path.join(REPO_ROOT, obsRoot)), `Obsolete root directory still exists: ${obsRoot}/`);
}
for (const obsSkill of OBSOLETE_SKILL_PATHS) {
  check(!fs.existsSync(path.join(SKILL_ROOT, obsSkill)), `Obsolete skill path still exists: skills/formforge/${obsSkill}`);
}

const movedGalleryPath = path.join(REPO_ROOT, "studio/src/gallery/gallery.html");
check(fs.existsSync(movedGalleryPath), "Moved gallery missing at studio/src/gallery/gallery.html");

// Alpha.1 migration manifest 100% coverage (when present)
const migrationManifestPath = path.join(REPO_ROOT, ".alpha1-evidence/migration-manifest.json");
if (fs.existsSync(migrationManifestPath)) {
  try {
    const manifest = JSON.parse(fs.readFileSync(migrationManifestPath, "utf8"));
    check(manifest.coveragePercent === 100, `migration-manifest.json coveragePercent expected 100, got ${manifest.coveragePercent}`);
    check(
      manifest.totalAccountedFiles === manifest.totalBaselineFiles && manifest.totalBaselineFiles > 0,
      `migration-manifest.json accounted (${manifest.totalAccountedFiles}) != baseline (${manifest.totalBaselineFiles})`,
    );
    const entries = Array.isArray(manifest.entries) ? manifest.entries : [];
    check(entries.length === manifest.totalBaselineFiles, `migration-manifest.json entries (${entries.length}) != totalBaselineFiles (${manifest.totalBaselineFiles})`);
    deferredMigrations = Number(manifest.countsByAction?.DEFER || 0);

    for (const entry of entries) {
      if (entry.action === "DELETE") {
        check(!fs.existsSync(path.join(REPO_ROOT, entry.sourcePath)), `Manifest DELETE entry still exists: ${entry.sourcePath}`);
      } else if (entry.action === "MOVE" && entry.destinationPath) {
        check(fs.existsSync(path.join(REPO_ROOT, entry.destinationPath)), `Manifest MOVE destination missing: ${entry.destinationPath}`);
      }
    }
  } catch (err) {
    check(false, `Failed to parse .alpha1-evidence/migration-manifest.json: ${err.message}`);
  }
} else {
  warnings.push(".alpha1-evidence/migration-manifest.json not present; skipped manifest coverage check");
}

// ============================================================================
// 4. REFERENCES, POLICY & CATALOG CHECKS
// ============================================================================
const actualRefFiles = collectFilesByExt(path.join(SKILL_ROOT, "references"), ".md").map((p) =>
  path.relative(SKILL_ROOT, p).split(path.sep).join("/"),
);
const expectedRefSorted = [...CANONICAL_15_REFERENCES].sort();
check(
  actualRefFiles.length === 15 &&
    expectedRefSorted.every((ref, idx) => actualRefFiles[idx] === ref),
  `Expected exact 15 canonical reference guides, got ${actualRefFiles.length}: [${actualRefFiles.join(", ")}]`,
);

// Validate providers.json, routing.json, and source-registry.json
if (fs.existsSync(providersPolicyPath)) {
  try {
    const providers = JSON.parse(fs.readFileSync(providersPolicyPath, "utf8"));
    check(providers && typeof providers === "object", "providers.json must be a JSON object");
  } catch (err) {
    check(false, `Invalid JSON in assets/policy/providers.json: ${err.message}`);
  }
}

if (fs.existsSync(routingPolicyPath)) {
  try {
    const routing = JSON.parse(fs.readFileSync(routingPolicyPath, "utf8"));
    check(routing && typeof routing === "object", "routing.json must be a JSON object");
    const refsToCheck = new Set();
    for (const r of routing.canonicalReferences || []) refsToCheck.add(r);
    for (const r of Object.keys(routing.fallbackTokensPerGuide || {})) refsToCheck.add(r);
    for (const intentObj of Object.values(routing.intents || {})) {
      if (intentObj?.workflowRef) refsToCheck.add(intentObj.workflowRef);
    }
    for (const regObj of Object.values(routing.registers || {})) {
      if (regObj?.ref) refsToCheck.add(regObj.ref);
    }
    for (const refRel of refsToCheck) {
      check(
        fs.existsSync(path.join(SKILL_ROOT, refRel)),
        `Reference path in routing.json does not exist: skills/formforge/${refRel}`,
      );
    }
  } catch (err) {
    check(false, `Invalid JSON in assets/policy/routing.json: ${err.message}`);
  }
}

if (fs.existsSync(sourceRegistryPath)) {
  try {
    const { loadSourceRegistry, validateSourceRegistry } = await import(
      pathToFileURL(path.join(SKILL_ROOT, "scripts/lib/discover/live-fetch.mjs")).href
    );
    const registry = loadSourceRegistry();
    const regCheck = validateSourceRegistry(registry);
    check(regCheck.valid === true, `source-registry.json validation failed: ${JSON.stringify(regCheck.errors)}`);
    check(Array.isArray(registry.sources) && registry.sources.length >= 10, `source-registry.json must list documented sources`);
  } catch (err) {
    check(false, `Failed validating source-registry.json: ${err.message}`);
  }
}

// Relative Markdown link validation
const mdTargets = [
  path.join(REPO_ROOT, "README.md"),
  path.join(REPO_ROOT, "CHANGELOG.md"),
  path.join(REPO_ROOT, "CONTRIBUTING.md"),
  skillMdPath,
  ...collectFilesByExt(path.join(REPO_ROOT, "docs"), ".md"),
  ...collectFilesByExt(path.join(SKILL_ROOT, "references"), ".md"),
];

let brokenLinks = 0;
for (const mdPath of mdTargets) {
  check(fs.existsSync(mdPath), `Missing documentation file: ${path.relative(REPO_ROOT, mdPath)}`);
  if (!fs.existsSync(mdPath)) continue;
  const text = fs.readFileSync(mdPath, "utf8");
  const strippedCode = text.replace(/```[\s\S]*?```/g, "");
  for (const m of strippedCode.matchAll(/\[[^\]]+\]\(([^)#]+)(?:#[^)]+)?\)/g)) {
    const href = m[1].trim();
    if (!href || /^(?:https?:|mailto:|file:|#)/.test(href)) continue;
    const resolved = path.resolve(path.dirname(mdPath), href);
    if (!fs.existsSync(resolved)) {
      brokenLinks += 1;
      check(false, `Broken relative Markdown link in ${path.relative(REPO_ROOT, mdPath)}: ${href}`);
    }
  }
}
if (brokenLinks === 0) {
  check(true, `All relative Markdown links valid across ${mdTargets.length} files`);
}

// Canonical catalog/index.json and v6 compositional patterns
const catalogIndexPath = path.join(SKILL_ROOT, "assets/catalog/index.json");
check(fs.existsSync(catalogIndexPath), "Missing canonical catalog index: skills/formforge/assets/catalog/index.json");
if (fs.existsSync(catalogIndexPath)) {
  try {
    const catalogData = JSON.parse(fs.readFileSync(catalogIndexPath, "utf8"));
    check(catalogData && typeof catalogData === "object", "Canonical catalog/index.json must be a JSON object");
  } catch (err) {
    check(false, `Invalid JSON in skills/formforge/assets/catalog/index.json: ${err.message}`);
  }
}

const patternsDir = path.join(SKILL_ROOT, "assets/catalog/patterns");
const patternFiles = collectFilesByExt(patternsDir, "pattern.json");
check(patternFiles.length >= 12, `Expected at least 12 v6 compositional pattern.json files, found ${patternFiles.length}`);

// ============================================================================
// 5. DISTRIBUTION HYGIENE & LICENSES CHECKS
// ============================================================================
const forbiddenSkillArtifacts = [];
function scanSkillHygiene(dir) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const rel = path.relative(REPO_ROOT, full);
    if (
      name === "node_modules" ||
      name === "package-lock.json" ||
      name === "gallery.html" ||
      name === ".formforge" ||
      name === "__pycache__" ||
      name.endsWith(".pyc")
    ) {
      forbiddenSkillArtifacts.push(rel);
      continue;
    }
    const st = fs.lstatSync(full);
    if (st.isSymbolicLink()) {
      forbiddenSkillArtifacts.push(`symlink:${rel}`);
      continue;
    }
    if (st.isDirectory()) scanSkillHygiene(full);
  }
}
scanSkillHygiene(SKILL_ROOT);
check(
  forbiddenSkillArtifacts.length === 0,
  `Forbidden files/artifacts inside skills/formforge/: ${forbiddenSkillArtifacts.join(", ")}`,
);

check(fs.existsSync(path.join(REPO_ROOT, "LICENSE")), "Missing root LICENSE file");
check(fs.existsSync(path.join(SKILL_ROOT, "LICENSE")), "Missing skills/formforge/LICENSE file");
const rootNoticesPath = path.join(REPO_ROOT, "THIRD_PARTY_NOTICES.md");
const skillNoticesPath = path.join(SKILL_ROOT, "THIRD_PARTY_NOTICES.md");
check(fs.existsSync(rootNoticesPath), "Missing root THIRD_PARTY_NOTICES.md file");
check(fs.existsSync(skillNoticesPath), "Missing skills/formforge/THIRD_PARTY_NOTICES.md file");
if (fs.existsSync(rootNoticesPath) && fs.existsSync(skillNoticesPath)) {
  check(
    fs.readFileSync(rootNoticesPath, "utf8") === fs.readFileSync(skillNoticesPath, "utf8"),
    "THIRD_PARTY_NOTICES.md and skills/formforge/THIRD_PARTY_NOTICES.md are out of sync",
  );
}

// Alpha.4 license-policy.json, component-taxonomy.json, bundled WOFF2 fonts (<= 400,000 bytes), and SIL-OFL-1.1.txt
if (fs.existsSync(licensePolicyPath)) {
  try {
    const lp = JSON.parse(fs.readFileSync(licensePolicyPath, "utf8"));
    check(lp && typeof lp === "object", "license-policy.json must be a JSON object");
  } catch (err) {
    check(false, `Invalid JSON in assets/policy/license-policy.json: ${err.message}`);
  }
}

if (fs.existsSync(componentTaxonomyPath)) {
  try {
    const tax = JSON.parse(fs.readFileSync(componentTaxonomyPath, "utf8"));
    const cats = Array.isArray(tax?.categories) ? tax.categories : [];
    check(cats.length === 8, `component-taxonomy.json must define 8 canonical categories, found ${cats.length}`);
  } catch (err) {
    check(false, `Invalid JSON in assets/catalog/component-taxonomy.json: ${err.message}`);
  }
}

const fontsDir = path.join(SKILL_ROOT, "assets/fonts");
const fontInventoryPath = path.join(fontsDir, "inventory.json");
const oflLicensePath = path.join(SKILL_ROOT, "assets/licenses/SIL-OFL-1.1.txt");
check(fs.existsSync(fontInventoryPath), "Missing bundled font inventory: skills/formforge/assets/fonts/inventory.json");
check(fs.existsSync(oflLicensePath), "Missing SIL OFL 1.1 license text: skills/formforge/assets/licenses/SIL-OFL-1.1.txt");
if (fs.existsSync(fontInventoryPath)) {
  try {
    const inv = JSON.parse(fs.readFileSync(fontInventoryPath, "utf8"));
    const woff2Files = collectFilesByExt(fontsDir, ".woff2");
    const totalWoff2Bytes = woff2Files.reduce((sum, f) => sum + fs.statSync(f).size, 0);
    check(woff2Files.length > 0, "Expected bundled .woff2 font files under skills/formforge/assets/fonts/");
    check(
      totalWoff2Bytes <= 400000,
      `Bundled WOFF2 font total (${totalWoff2Bytes} bytes) exceeds 400,000-byte limit`,
    );
    check(
      inv.totalBytes === totalWoff2Bytes,
      `Font inventory totalBytes (${inv.totalBytes}) does not match actual WOFF2 total (${totalWoff2Bytes})`,
    );
    check(inv.policy?.fontshareBundled === false, "Font inventory must confirm fontshareBundled === false");
  } catch (err) {
    check(false, `Invalid bundled font inventory: ${err.message}`);
  }
}

// ============================================================================
// 6. SCHEMA VALIDATION CHECKS
// ============================================================================
try {
  const { validateEnvelope, loadSchema } = await import(
    pathToFileURL(path.join(SKILL_ROOT, "scripts/lib/core/schema.mjs")).href
  );
  const envSchema = loadSchema("tool-envelope");
  check(envSchema?.title === "FormforgeToolEnvelope", "tool-envelope.schema.json must have title FormforgeToolEnvelope");

  const dirSchema = loadSchema("design-direction");
  check(dirSchema && dirSchema.type === "object", "design-direction.schema.json must load cleanly as an object schema");

  const princSchema = loadSchema("design-principle");
  check(princSchema && princSchema.type === "object", "design-principle.schema.json must load cleanly as an object schema");

  const visualSchema = loadSchema("visual-manifest");
  check(visualSchema && visualSchema.type === "object", "visual-manifest.schema.json must load cleanly as an object schema");

  const issueSchema = loadSchema("issue");
  check(issueSchema && issueSchema.type === "object", "issue.schema.json must load cleanly as an object schema");

  const execStateSchema = loadSchema("execution-state");
  check(execStateSchema && execStateSchema.type === "object", "execution-state.schema.json must load cleanly as an object schema");

  const handoffMsgSchema = loadSchema("handoff-message");
  check(handoffMsgSchema && handoffMsgSchema.type === "object", "handoff-message.schema.json must load cleanly as an object schema");

  // Beta.1 benchmark schemas and 22-task registry validation
  const benchTaskSchemaPath = path.join(REPO_ROOT, "benchmarks/schemas/benchmark-task.schema.json");
  const benchRunSchemaPath = path.join(REPO_ROOT, "benchmarks/schemas/benchmark-run.schema.json");
  const benchRegistryPath = path.join(REPO_ROOT, "benchmarks/tasks/registry.json");
  check(fs.existsSync(benchTaskSchemaPath), "Missing benchmarks/schemas/benchmark-task.schema.json");
  check(fs.existsSync(benchRunSchemaPath), "Missing benchmarks/schemas/benchmark-run.schema.json");
  check(fs.existsSync(benchRegistryPath), "Missing benchmarks/tasks/registry.json");
  if (fs.existsSync(benchRegistryPath)) {
    const { loadTaskRegistry } = await import(
      pathToFileURL(path.join(REPO_ROOT, "benchmarks/lib/tasks.mjs")).href
    );
    const reg = loadTaskRegistry();
    check(reg.tasks.length >= 22, `Expected >= 22 benchmark tasks, found ${reg.tasks.length}`);
  }

  // Beta.2 persistent regression corpus validation
  const regCorpusPath = path.join(REPO_ROOT, "benchmarks/regression-corpus/manifest.json");
  check(fs.existsSync(regCorpusPath), "Missing benchmarks/regression-corpus/manifest.json");
  if (fs.existsSync(regCorpusPath)) {
    const corpus = JSON.parse(fs.readFileSync(regCorpusPath, "utf8"));
    check(Array.isArray(corpus.cases) && corpus.cases.length >= 8, `Expected >= 8 regression corpus cases, found ${corpus.cases?.length ?? 0}`);
    for (const c of corpus.cases || []) {
      if (c.sourcePath) {
        check(fs.existsSync(path.join(REPO_ROOT, c.sourcePath)), `Missing regression corpus sourcePath: ${c.sourcePath}`);
      }
    }
  }

  // Beta.3 examples, getting-started doc, and clean fixture directory checks
  check(fs.existsSync(path.join(REPO_ROOT, "examples/README.md")), "Missing examples/README.md");
  check(fs.existsSync(path.join(REPO_ROOT, "docs/getting-started.md")), "Missing docs/getting-started.md");
  // RC.1 scope manifest and release notes validation
  const rcManifestPath = path.join(REPO_ROOT, "docs/releases/v6.0.0-rc.1-manifest.json");
  const rcNotesPath = path.join(REPO_ROOT, "docs/releases/v6.0.0-rc.1-notes.md");
  check(fs.existsSync(rcManifestPath), "Missing docs/releases/v6.0.0-rc.1-manifest.json");
  check(fs.existsSync(rcNotesPath), "Missing docs/releases/v6.0.0-rc.1-notes.md");
  if (fs.existsSync(rcManifestPath)) {
    const rcM = JSON.parse(fs.readFileSync(rcManifestPath, "utf8"));
    check(rcM.version === EXPECTED_VERSION, `RC manifest version mismatch: ${rcM.version} !== ${EXPECTED_VERSION}`);
    check(rcM.publicationStatus === "NOT_PUBLISHED", `RC manifest publicationStatus must remain NOT_PUBLISHED`);
  }
  const fixturesDir = path.join(REPO_ROOT, "benchmarks/fixtures");
  if (fs.existsSync(fixturesDir)) {
    const strayFixtureDirs = [];
    const scanFixtures = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const full = path.join(dir, entry.name);
        if (entry.name === ".formforge") strayFixtureDirs.push(path.relative(REPO_ROOT, full));
        else scanFixtures(full);
      }
    };
    scanFixtures(fixturesDir);
    check(strayFixtureDirs.length === 0, `Stray .formforge directories found inside fixtures: ${strayFixtureDirs.join(", ")}`);
  }

  const validOk = validateEnvelope({
    schemaVersion: "1.1.0",
    command: "version",
    ok: true,
    exitCode: 0,
    durationMs: 1.5,
    offloaded: false,
    artifactPath: null,
    warnings: [],
    data: { version: EXPECTED_VERSION },
  });
  check(validOk.valid === true, `Valid ok envelope failed validation: ${JSON.stringify(validOk.errors)}`);

  const validOffloaded = validateEnvelope({
    schemaVersion: "1.1.0",
    command: "discover",
    ok: true,
    exitCode: 0,
    durationMs: 12,
    offloaded: true,
    artifactPath: ".formforge/artifacts/discover-1.json",
    warnings: [],
    data: { summary: true, command: "discover" },
  });
  check(validOffloaded.valid === true, `Valid offloaded envelope failed validation: ${JSON.stringify(validOffloaded.errors)}`);

  const invalidMismatch = validateEnvelope({
    schemaVersion: "1.1.0",
    command: "doctor",
    ok: true,
    exitCode: 3,
    durationMs: 1,
    offloaded: false,
    artifactPath: null,
    warnings: [],
    data: {},
  });
  check(invalidMismatch.valid === false, "Invalid envelope (ok=true, exitCode=3) unexpectedly passed validation");

  const invalidOffload = validateEnvelope({
    schemaVersion: "1.1.0",
    command: "discover",
    ok: true,
    exitCode: 0,
    durationMs: 1,
    offloaded: true,
    artifactPath: null,
    warnings: [],
    data: {},
  });
  check(invalidOffload.valid === false, "Invalid envelope (offloaded=true, artifactPath=null) unexpectedly passed validation");

  const invalidSchemaVer = validateEnvelope({
    schemaVersion: "1.0.0",
    command: "version",
    ok: true,
    exitCode: 0,
    durationMs: 0,
    offloaded: false,
    artifactPath: null,
    warnings: [],
    data: {},
  });
  check(invalidSchemaVer.valid === false, "Invalid envelope (schemaVersion=1.0.0) unexpectedly passed validation");
} catch (err) {
  check(false, `Schema validation check failed: ${err.message}`);
}

const report = {
  ok: errors.length === 0,
  milestone: MILESTONE,
  checksPassed,
  checksFailed,
  checksBlocked,
  deferredMigrations,
  errorCount: errors.length,
  errors,
  warnings,
};

console.log(JSON.stringify(report, null, 2));
if (errors.length > 0) process.exit(1);
