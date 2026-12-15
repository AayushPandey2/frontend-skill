#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const SKILL_ROOT = path.join(REPO_ROOT, "skills/formforge");

const errors = [];
const warnings = [];

const check = (cond, msg) => {
  if (!cond) errors.push(msg);
};

// 1. SKILL.md <= 60 lines & obsolete directory removal checks
const skillMd = fs.readFileSync(path.join(SKILL_ROOT, "SKILL.md"), "utf8");
const skillLines = skillMd.trimEnd().split(/\r?\n/).length;
check(skillLines <= 60, `skills/formforge/SKILL.md has ${skillLines} lines (max 60)`);

for (const obsRoot of ["engine", "policy", "kit", "catalog"]) {
  check(!fs.existsSync(path.join(REPO_ROOT, obsRoot)), `Duplicate root directory still exists: ${obsRoot}/`);
}
for (const obsSkill of ["commands", "knowledge", "roadmaps", "runtime", "scripts/inspect.js"]) {
  check(!fs.existsSync(path.join(SKILL_ROOT, obsSkill)), `Obsolete skill path still exists: skills/formforge/${obsSkill}`);
}

// 2. No __pycache__ or .pyc artifacts
function scanBadArtifacts(dir) {
  for (const name of fs.readdirSync(dir)) {
    if ([".git", "node_modules", ".formforge", "dist"].includes(name)) continue;
    const full = path.join(dir, name);
    const st = fs.lstatSync(full);
    if (name === "__pycache__" || name.endsWith(".pyc")) {
      errors.push(`Forbidden Python cache artifact in tree: ${path.relative(REPO_ROOT, full)}`);
      continue;
    }
    if (st.isDirectory()) scanBadArtifacts(full);
  }
}
scanBadArtifacts(REPO_ROOT);

// 3. Schemas, policy, rules -> INSPECTOR_REGISTRY & 44-rule parity completeness
const { listSchemaFiles, getValidator } = await import(
  pathToFileURL(path.join(SKILL_ROOT, "scripts/lib/core/schema.mjs")).href
);
for (const sf of listSchemaFiles()) {
  try {
    getValidator(sf.replace(".schema.json", ""));
  } catch (e) {
    errors.push(`Schema failed compilation (${sf}): ${e.message}`);
  }
}

const { INSPECTOR_REGISTRY } = await import(
  pathToFileURL(path.join(SKILL_ROOT, "scripts/lib/audit/registry.mjs")).href
);
const { loadRuleRegistry } = await import(
  pathToFileURL(path.join(SKILL_ROOT, "scripts/lib/policy/registry.mjs")).href
);
const { bundle, byId, legacyToV5 } = loadRuleRegistry();
for (const r of bundle.rules) {
  check(Boolean(INSPECTOR_REGISTRY[r.inspector]), `Rule '${r.id}' references missing inspector '${r.inspector}'`);
  check(byId.has(r.id), `Rule '${r.id}' missing from registry map`);
  for (const field of ["positiveTest", "negativeTest"]) {
    const testRef = String(r[field] || "").split("#")[0];
    check(Boolean(testRef) && fs.existsSync(path.join(REPO_ROOT, testRef)), `Rule '${r.id}' ${field} points to missing file '${testRef}'`);
  }
}
check(legacyToV5.size === 44, `Expected 44 legacy rules mapped in rules.json, found ${legacyToV5.size}`);

// 4. Sole numeric thresholds file check (no duplicate numeric thresholds keys in JSON files)
const thresholds = JSON.parse(fs.readFileSync(path.join(SKILL_ROOT, "assets/policy/thresholds.json"), "utf8"));
const thresholdKeys = Object.keys(thresholds).filter((k) => k !== "schemaVersion" && typeof thresholds[k] === "number");
for (const policyFile of fs.readdirSync(path.join(SKILL_ROOT, "assets/policy"))) {
  if (!policyFile.endsWith(".json") || policyFile === "thresholds.json") continue;
  const raw = JSON.parse(fs.readFileSync(path.join(SKILL_ROOT, "assets/policy", policyFile), "utf8"));
  for (const k of thresholdKeys) {
    if (Object.hasOwn(raw, k) && typeof raw[k] === "number") {
      errors.push(`Duplicate numeric threshold '${k}' defined inside assets/policy/${policyFile}`);
    }
  }
}

// 5. ES module import-cycle check & runtime isolation check across skills/formforge/scripts
const graph = new Map();
function collectMjs(dir) {
  const files = [];
  for (const name of fs.readdirSync(dir)) {
    if (name === "node_modules") continue;
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) files.push(...collectMjs(full));
    else if (full.endsWith(".mjs")) files.push(full);
  }
  return files;
}
const runtimeScripts = collectMjs(path.join(SKILL_ROOT, "scripts"));
for (const f of runtimeScripts) {
  const src = fs.readFileSync(f, "utf8");
  const deps = [];
  for (const m of src.matchAll(/(?:import|export)\s+[^'"]*from\s+["'](\.[^"']+)["']|import\s*\(\s*["'](\.[^"']+)["']\s*\)/g)) {
    const spec = m[1] || m[2];
    const resolved = path.resolve(path.dirname(f), spec);
    if (!resolved.startsWith(SKILL_ROOT + path.sep)) {
      errors.push(`Runtime import escapes SKILL_ROOT: ${path.relative(REPO_ROOT, f)} -> ${spec}`);
    }
    if (!fs.existsSync(resolved)) {
      errors.push(`Broken runtime relative import: ${path.relative(REPO_ROOT, f)} -> ${spec}`);
    } else if (resolved.endsWith(".mjs")) {
      deps.push(resolved);
    }
  }
  graph.set(f, deps);
}

const visiting = new Set();
const visited = new Set();
function detectCycle(node, trail = []) {
  if (visiting.has(node)) {
    const start = trail.indexOf(node);
    errors.push(`Circular ESM import detected: ${trail.slice(start).concat(node).map((p) => path.relative(SKILL_ROOT, p)).join(" -> ")}`);
    return;
  }
  if (visited.has(node)) return;
  visiting.add(node);
  for (const dep of graph.get(node) || []) {
    detectCycle(dep, [...trail, node]);
  }
  visiting.delete(node);
  visited.add(node);
}
for (const node of graph.keys()) detectCycle(node);

// 6. Relative Markdown link check & ASD-STE100 procedural heading lint
const mdTargets = [
  path.join(REPO_ROOT, "README.md"),
  path.join(REPO_ROOT, "CHANGELOG.md"),
  path.join(REPO_ROOT, "CONTRIBUTING.md"),
  path.join(SKILL_ROOT, "SKILL.md"),
  ...fs.readdirSync(path.join(REPO_ROOT, "docs")).filter((f) => f.endsWith(".md")).map((f) => path.join(REPO_ROOT, "docs", f)),
];
function walkRefs(dir) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walkRefs(full);
    else if (full.endsWith(".md")) mdTargets.push(full);
  }
}
walkRefs(path.join(SKILL_ROOT, "references"));

const REQUIRED_PROC_HEADINGS = [
  "TRIGGER ALARM",
  "USE THIS WHEN",
  "DO NOT USE THIS WHEN",
  "REQUIRED INPUTS",
  "PROCEDURE",
  "VERIFICATION GATE",
];

for (const mdPath of mdTargets) {
  check(fs.existsSync(mdPath), `Missing documentation file: ${path.relative(REPO_ROOT, mdPath)}`);
  if (!fs.existsSync(mdPath)) continue;
  const text = fs.readFileSync(mdPath, "utf8");
  const strippedCode = text.replace(/```[\s\S]*?```/g, "");
  for (const m of strippedCode.matchAll(/\[[^\]]+\]\(([^)#]+)(?:#[^)]+)?\)/g)) {
    const href = m[1].trim();
    if (/^(?:https?:|mailto:|file:|#)/.test(href)) continue;
    const resolved = path.resolve(path.dirname(mdPath), href);
    if (!fs.existsSync(resolved)) {
      errors.push(`Broken Markdown link in ${path.relative(REPO_ROOT, mdPath)}: ${href}`);
    }
  }
  const relSkill = path.relative(path.join(SKILL_ROOT, "references"), mdPath).split(path.sep).join("/");
  if (relSkill.startsWith("commands/") || relSkill.startsWith("roadmaps/")) {
    for (const h of REQUIRED_PROC_HEADINGS) {
      if (!text.includes(h)) {
        errors.push(`Missing procedural heading '${h}' in ${path.relative(REPO_ROOT, mdPath)}`);
      }
    }
  }
}

// 7. Root package.json scripts check
const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
for (const scriptKey of [
  "validate", "test", "test:unit", "test:routing", "test:catalog",
  "test:browser", "test:mutation", "test:install", "build:distribution", "benchmark", "studio",
]) {
  check(Boolean(pkg.scripts?.[scriptKey]), `Missing required root package.json script: '${scriptKey}'`);
}

console.log(JSON.stringify({
  ok: errors.length === 0,
  checkedScripts: runtimeScripts.length,
  checkedMarkdownFiles: mdTargets.length,
  checkedRules: bundle.rules.length,
  checkedLegacyRules: legacyToV5.size,
  errorCount: errors.length,
  errors,
  warnings,
}, null, 2));

if (errors.length > 0) process.exit(1);
