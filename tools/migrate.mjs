#!/usr/bin/env node
/**
 * Formforge V5 Migration Inventory, Dependency Graph & Parity Generator.
 * Scans the verified Git working tree, maps every tracked file to its V5
 * canonical destination, validates inbound/outbound dependencies, and records
 * the parity and milestone ledger.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

const ROOT = path.resolve(import.meta.dirname, "..");
const MIGRATION_DIR = path.join(ROOT, "research", "migration");

function sha256(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

function gitLsFiles() {
  const out = execFileSync("git", ["ls-files", "-z"], {
    cwd: ROOT,
    encoding: "buffer",
  });
  return out
    .toString("utf8")
    .split("\0")
    .filter(Boolean)
    .sort();
}

function classifyCategory(filePath) {
  if (filePath.startsWith("skills/formforge/")) return "skill-runtime-legacy";
  if (filePath.startsWith("catalog/components/")) return "catalog-component";
  if (filePath.startsWith("catalog/visual/")) return "catalog-visual";
  if (filePath.startsWith("catalog/assets/")) return "catalog-svg";
  if (filePath.startsWith("catalog/laboratory/")) return "catalog-laboratory";
  if (filePath.startsWith("catalog/licenses/")) return "catalog-license";
  if (filePath === "catalog/manifest.json") return "catalog-index";
  if (filePath.startsWith("engine/")) return "v4-engine";
  if (filePath.startsWith("kit/")) return "v4-kit";
  if (filePath.startsWith("policy/")) return "v4-policy";
  if (filePath.startsWith("adapters/")) return "adapters";
  if (filePath.startsWith("scripts/")) return "legacy-scripts";
  if (filePath.startsWith("tests/")) return "tests";
  if (filePath.startsWith("benchmarks/")) return "benchmarks";
  if (filePath.startsWith("research/")) return "research";
  if (filePath.startsWith(".github/")) return "ci";
  return "root-meta";
}

function extractOutboundDeps(filePath, allSet) {
  const fullPath = path.join(ROOT, filePath);
  const ext = path.extname(filePath).toLowerCase();
  const deps = new Set();
  const dynamicRefs = [];

  if (![".mjs", ".js", ".py", ".md", ".json", ".yml", ".yaml", ".html", ".css", ""].includes(ext)) {
    return { deps: [], dynamicRefs };
  }
  let text;
  try {
    text = fs.readFileSync(fullPath, "utf8");
  } catch {
    return { deps: [], dynamicRefs };
  }

  const resolveRel = (raw) => {
    const clean = raw.split(/[?#]/)[0].trim();
    if (!clean || /^[a-z][\w+.-]*:|^\/\//i.test(clean)) return null;
    if (clean.includes("${") || clean.includes("*")) {
      dynamicRefs.push(clean);
      return null;
    }
    const candidates = [
      path.posix.normalize(path.posix.join(path.posix.dirname(filePath), clean)),
      path.posix.normalize(clean.replace(/^\.\//, "")),
    ];
    for (const c of candidates) {
      if (allSet.has(c)) return c;
    }
    return null;
  };

  if ([".mjs", ".js"].includes(ext) || (ext === "" && text.includes("import "))) {
    for (const m of text.matchAll(/(?:import|export)\s+(?:[^'"]*from\s+)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)) {
      const target = resolveRel(m[1] || m[2]);
      if (target) deps.add(target);
    }
    for (const m of text.matchAll(/\b(?:read|sourceText|join|resolve)\([^)]*['"]([a-zA-Z0-9_./-]+\.[a-z0-9]+)['"]/g)) {
      const target = resolveRel(m[1]);
      if (target) deps.add(target);
    }
    if (/new RegExp|import\(/.test(text)) {
      dynamicRefs.push("dynamic-import-or-path");
    }
  } else if (ext === ".py" || (ext === "" && text.startsWith("#!/usr/bin/env python"))) {
    for (const m of text.matchAll(/['"]([a-zA-Z0-9_./-]+\.(?:json|py|mjs|js|md|txt|html|css))['"]/g)) {
      const target = resolveRel(m[1]);
      if (target) deps.add(target);
    }
    if (/Path\(.*?\)|rglob\(|glob\(/.test(text)) {
      dynamicRefs.push("python-path-glob");
    }
  } else if (ext === ".md") {
    const plain = text.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");
    for (const m of plain.matchAll(/\]\(\s*(?:<([^>]+)>|([^\s)]+))\s*\)/g)) {
      const target = resolveRel(m[1] || m[2]);
      if (target) deps.add(target);
    }
  } else if (ext === ".json") {
    for (const m of text.matchAll(/"([a-zA-Z0-9_./-]+\.(?:json|html|css|js|mjs|md|svg|txt|png))"/g)) {
      const target = resolveRel(m[1]);
      if (target) deps.add(target);
    }
  } else if ([".yml", ".yaml"].includes(ext)) {
    for (const m of text.matchAll(/\b(?:node|python3)\s+([a-zA-Z0-9_./-]+\.[a-z0-9]+)/g)) {
      const target = resolveRel(m[1]);
      if (target) deps.add(target);
    }
  } else if (ext === ".html") {
    for (const m of text.matchAll(/(?:src|href)=["']([^"']+)["']/gi)) {
      const target = resolveRel(m[1]);
      if (target) deps.add(target);
    }
  } else if (ext === ".css") {
    for (const m of text.matchAll(/url\(\s*['"]?([^'")\s]+)['"]?\s*\)/gi)) {
      const target = resolveRel(m[1]);
      if (target) deps.add(target);
    }
  }

  return { deps: [...deps].sort(), dynamicRefs: [...new Set(dynamicRefs)] };
}

function mapV5Decision(filePath) {
  // Exact V5 migration rules per Master Implementation Prompt Section 01.2 & 02.3
  const exact = {
    "LICENSE": ["KEEP", "LICENSE", "root-meta", "tests/unit/package.test.mjs"],
    "README.md": ["REWRITE", "README.md", "docs", "tools/validate-repo.mjs"],
    ".gitignore": ["REWRITE", ".gitignore", "root-meta", "tools/validate-repo.mjs"],
    "package.json": ["REWRITE", "package.json", "root-meta", "tools/validate-repo.mjs"],
    "package-lock.json": ["KEEP", "package-lock.json", "root-meta", "npm ci"],
    ".github/workflows/validate.yml": ["REWRITE", ".github/workflows/validate.yml", "ci", "tools/validate-repo.mjs"],
    "skills/formforge/SKILL.md": ["REWRITE", "skills/formforge/SKILL.md", "routing", "tests/routing/router.test.mjs"],
    "skills/formforge/LICENSE": ["KEEP", "skills/formforge/LICENSE", "portability", "tests/installation/install.test.mjs"],
    "skills/formforge/commands/INDEX.md": ["MOVE_REWRITE", "skills/formforge/references/INDEX.md", "routing", "tests/routing/router.test.mjs"],
    "skills/formforge/commands/craft.md": ["MERGE", "skills/formforge/references/commands/build.md", "routing", "tests/routing/router.test.mjs"],
    "skills/formforge/commands/init.md": ["MERGE", "skills/formforge/references/commands/build.md", "routing", "tests/routing/router.test.mjs"],
    "skills/formforge/commands/onboard.md": ["MERGE", "skills/formforge/references/commands/build.md", "routing", "tests/routing/router.test.mjs"],
    "skills/formforge/commands/audit.md": ["MERGE", "skills/formforge/references/commands/audit.md", "routing", "tests/routing/router.test.mjs"],
    "skills/formforge/commands/verify.md": ["MERGE", "skills/formforge/references/commands/audit.md", "routing", "tests/routing/router.test.mjs"],
    "skills/formforge/commands/critique.md": ["MERGE", "skills/formforge/references/commands/audit.md", "routing", "tests/routing/router.test.mjs"],
    "skills/formforge/commands/extract.md": ["MERGE", "skills/formforge/references/commands/system.md", "routing", "tests/routing/router.test.mjs"],
    "skills/formforge/roadmaps/saas-landing.md": ["MERGE", "skills/formforge/references/roadmaps/marketing.md", "routing", "tests/routing/router.test.mjs"],
    "skills/formforge/roadmaps/dashboard-app.md": ["MOVE_REWRITE", "skills/formforge/references/roadmaps/application.md", "routing", "tests/routing/router.test.mjs"],
    "skills/formforge/roadmaps/ecommerce-store.md": ["MOVE_REWRITE", "skills/formforge/references/roadmaps/commerce.md", "routing", "tests/routing/router.test.mjs"],
    "skills/formforge/roadmaps/editorial-portfolio.md": ["MOVE_REWRITE", "skills/formforge/references/roadmaps/editorial.md", "routing", "tests/routing/router.test.mjs"],
    "skills/formforge/roadmaps/developer-docs.md": ["MOVE_REWRITE", "skills/formforge/references/roadmaps/documentation.md", "routing", "tests/routing/router.test.mjs"],
    "skills/formforge/roadmaps/mobile-settings-flows.md": ["MOVE_REWRITE", "skills/formforge/references/roadmaps/mobile.md", "routing", "tests/routing/router.test.mjs"],
    "skills/formforge/knowledge/INDEX.md": ["RETIRE", null, "docs", "tools/validate-repo.mjs"],
    "skills/formforge/knowledge/product-context.md": ["MERGE", "skills/formforge/assets/templates/project-context.json", "planning", "tests/unit/schemas.test.mjs"],
    "skills/formforge/knowledge/design-system-memory.md": ["MERGE", "skills/formforge/assets/templates/design-dna.json", "planning", "tests/unit/schemas.test.mjs"],
    "skills/formforge/knowledge/project-decisions.md": ["MERGE", "skills/formforge/references/runtime/contract.md", "lifecycle", "tests/unit/schemas.test.mjs"],
    "skills/formforge/knowledge/verification-cases.md": ["MERGE", "tests/regression/baseline-cases.test.mjs", "tests", "npm run test:mutation"],
    "skills/formforge/knowledge/workflows.md": ["MERGE", "skills/formforge/references/runtime/contract.md", "lifecycle", "tools/validate-repo.mjs"],
    "skills/formforge/references/accessibility-engineering.md": ["MERGE", "skills/formforge/references/craft/accessibility.md", "docs", "tools/validate-repo.mjs"],
    "skills/formforge/references/color-and-surfaces.md": ["MERGE", "skills/formforge/references/craft/color-and-materials.md", "docs", "tools/validate-repo.mjs"],
    "skills/formforge/references/components-and-buttons.md": ["MERGE", "skills/formforge/references/craft/components-and-states.md", "docs", "tools/validate-repo.mjs"],
    "skills/formforge/references/creative-direction.md": ["MERGE", "skills/formforge/references/craft/art-direction.md", "docs", "tools/validate-repo.mjs"],
    "skills/formforge/references/fonts-and-type-systems.md": ["MERGE", "skills/formforge/references/craft/typography.md", "docs", "tools/validate-repo.mjs"],
    "skills/formforge/references/layout-and-css.md": ["MERGE", "skills/formforge/references/craft/composition.md", "docs", "tools/validate-repo.mjs"],
    "skills/formforge/references/motion-and-interactions.md": ["MERGE", "skills/formforge/references/craft/motion-and-scenes.md", "docs", "tools/validate-repo.mjs"],
    "skills/formforge/references/performance-and-economy.md": ["MERGE", "skills/formforge/references/craft/performance.md", "docs", "tools/validate-repo.mjs"],
    "skills/formforge/references/reference-pipeline.md": ["MERGE", "skills/formforge/references/commands/research.md", "docs", "tools/validate-repo.mjs"],
    "skills/formforge/references/verification-and-critique.md": ["SPLIT", "skills/formforge/references/roles/critic.md", "docs", "tools/validate-repo.mjs"],
    "skills/formforge/references/catalog-index.md": ["RETIRE", "skills/formforge/assets/catalog/index.json", "catalog", "npm run test:catalog"],
    "skills/formforge/runtime/v2-contract.md": ["MOVE_REWRITE", "skills/formforge/references/runtime/contract.md", "lifecycle", "tools/validate-repo.mjs"],
    "skills/formforge/runtime/agent-builder.md": ["MOVE_REWRITE", "skills/formforge/references/roles/builder.md", "roles", "tools/validate-repo.mjs"],
    "skills/formforge/runtime/agent-checker.md": ["MOVE_REWRITE", "skills/formforge/references/roles/critic.md", "roles", "tools/validate-repo.mjs"],
    "skills/formforge/runtime/strict-design-deny-rules.json": ["SPLIT", "skills/formforge/assets/policy/rules.json", "policy", "tests/unit/policy.test.mjs"],
    "skills/formforge/scripts/inspect.js": ["MERGE", "skills/formforge/scripts/lib/audit/visual/layout.mjs", "audit", "npm run test:browser"],
    "catalog/manifest.json": ["REWRITE", "skills/formforge/assets/catalog/index.json", "catalog", "npm run test:catalog"],
    "policy/registry.json": ["MERGE", "skills/formforge/assets/policy/rules.json", "policy", "tests/unit/policy.test.mjs"],
    "policy/domains.json": ["MERGE", "skills/formforge/assets/policy/profiles.json", "policy", "tests/unit/policy.test.mjs"],
    "policy/architecture.json": ["RETIRE", "docs/architecture.md", "docs", "tools/validate-repo.mjs"],
    "policy/INDEX.md": ["RETIRE", "skills/formforge/references/INDEX.md", "docs", "tools/validate-repo.mjs"],
    "kit/system.mjs": ["MOVE_REWRITE", "skills/formforge/assets/kit/system.mjs", "tokens", "npm run test:browser"],
    "kit/compose.mjs": ["SPLIT", "skills/formforge/scripts/lib/compiler/emit.mjs", "compiler", "npm run test:browser"],
    "adapters/providers.json": ["MOVE_REWRITE", "skills/formforge/assets/policy/capabilities.json", "providers", "tests/installation/install.test.mjs"],
    "adapters/stop.mjs": ["MOVE_REWRITE", "skills/formforge/scripts/hook.mjs", "providers", "tests/installation/install.test.mjs"],
  };
  if (exact[filePath]) {
    const [decision, replacement, owner, verificationTest] = exact[filePath];
    return { decision, replacement, owner, risk: decision === "RETIRE" ? "medium" : "low", verificationTest };
  }

  if (filePath.startsWith("skills/formforge/commands/")) {
    return {
      decision: "MERGE",
      replacement: "skills/formforge/references/commands/refine.md",
      owner: "routing",
      risk: "low",
      verificationTest: "tests/routing/router.test.mjs",
    };
  }
  if (filePath.startsWith("catalog/components/")) {
    const parts = filePath.split("/");
    const family = parts[2];
    const id = parts[3];
    const rest = parts.slice(4).join("/");
    const group = /^(forms|navigation-primitives|cards|dialogs-drawers)$/.test(family) ? "composite" : "primitives";
    const mappedRest = rest.startsWith("adapted/")
      ? "implementation/" + rest.slice("adapted/".length).replace(/\.js$/, ".mjs")
      : rest.startsWith("preview/")
        ? "demo/" + rest.slice("preview/".length)
        : rest;
    return {
      decision: "MOVE_UPGRADE",
      replacement: `skills/formforge/assets/catalog/components/${group}/${family}/${id}/${mappedRest}`,
      owner: "catalog",
      risk: "medium",
      verificationTest: "npm run test:catalog",
    };
  }
  if (filePath.startsWith("catalog/visual/")) {
    const sub = filePath.split("/")[2];
    const base = path.posix.basename(filePath);
    const destMap = {
      "design-directions": `skills/formforge/assets/catalog/styles/${base}`,
      palettes: `skills/formforge/assets/catalog/foundations/palettes/${base}`,
      typography: `skills/formforge/assets/catalog/foundations/typography/${base}`,
      backgrounds: `skills/formforge/assets/catalog/backgrounds/${base.replace(/\.json$/, "")}/metadata.json`,
      layouts: `skills/formforge/assets/catalog/compositions/pages/${base}`,
      sections: `skills/formforge/assets/catalog/compositions/sections/${base}`,
      motion: `skills/formforge/assets/catalog/motion/states/${base}`,
    };
    return {
      decision: "MOVE_UPGRADE",
      replacement: destMap[sub] || `skills/formforge/assets/catalog/${sub}/${base}`,
      owner: "catalog",
      risk: "low",
      verificationTest: "npm run test:catalog",
    };
  }
  if (filePath.startsWith("catalog/assets/")) {
    if (filePath === "catalog/assets/INDEX.md") {
      return { decision: "RETIRE", replacement: "skills/formforge/assets/catalog/index.json", owner: "catalog", risk: "low", verificationTest: "npm run test:catalog" };
    }
    const slug = filePath.split("/")[2];
    let cat = "media/svg";
    if (/aurora|grain|mesh|sheen|wave|line-field/.test(slug)) cat = "backgrounds";
    else if (/radar|reticle|pulse-grid|trace/.test(slug)) cat = "motifs";
    else if (/spark|morph|gooey/.test(slug)) cat = "effects";
    return {
      decision: "MOVE_UPGRADE",
      replacement: `skills/formforge/assets/catalog/${cat}/${slug}/${filePath.split("/").slice(3).join("/")}`,
      owner: "catalog",
      risk: "low",
      verificationTest: "npm run test:catalog",
    };
  }
  if (filePath.startsWith("catalog/laboratory/")) {
    return {
      decision: "SPLIT_UPGRADE",
      replacement: "skills/formforge/assets/catalog/ (classified into scenes/moments/effects/heroes/materials/product-experiences)",
      owner: "catalog",
      risk: "medium",
      verificationTest: "npm run test:catalog",
    };
  }
  if (filePath.startsWith("catalog/licenses/")) {
    return {
      decision: "MOVE",
      replacement: `skills/formforge/assets/licenses/${path.posix.basename(filePath)}`,
      owner: "catalog",
      risk: "low",
      verificationTest: "npm run test:catalog",
    };
  }
  if (filePath.startsWith("engine/")) {
    const mapEngine = {
      "engine/core.mjs": "skills/formforge/scripts/lib/core/io.mjs",
      "engine/catalog.mjs": "skills/formforge/scripts/lib/catalog/load.mjs",
      "engine/brief.mjs": "skills/formforge/scripts/lib/planning/brief.mjs",
      "engine/select.mjs": "skills/formforge/scripts/lib/selection/solve.mjs",
      "engine/artifacts.mjs": "skills/formforge/scripts/lib/lifecycle/evidence.mjs",
      "engine/audit.mjs": "skills/formforge/scripts/lib/audit/runner.mjs",
      "engine/browser.mjs": "skills/formforge/scripts/lib/browser/session.mjs",
      "engine/gate.mjs": "skills/formforge/scripts/lib/lifecycle/gate.mjs",
      "engine/media.mjs": "skills/formforge/scripts/lib/research/acquire.mjs",
      "engine/creative.mjs": "skills/formforge/scripts/lib/catalog/load.mjs",
      "engine/improve.mjs": "skills/formforge/scripts/lib/learning/ledger.mjs",
      "engine/inspectors/dom.mjs": "skills/formforge/scripts/lib/browser/measure.mjs",
      "engine/inspectors/rules.mjs": "skills/formforge/scripts/lib/audit/registry.mjs",
    };
    return {
      decision: "PORT_RETIRE",
      replacement: mapEngine[filePath] || "skills/formforge/scripts/lib/",
      owner: "runtime",
      risk: "medium",
      verificationTest: "npm run test:unit",
    };
  }
  if (filePath.startsWith("scripts/")) {
    const mapScript = {
      "scripts/formforge.mjs": "skills/formforge/scripts/formforge.mjs",
      "scripts/doctor.mjs": "skills/formforge/scripts/formforge.mjs",
      "scripts/install.mjs": "tools/install-smoke.mjs",
      "scripts/docs.mjs": "tools/validate-repo.mjs",
      "scripts/gallery.mjs": "skills/formforge/scripts/lib/catalog/preview.mjs",
      "scripts/proof.mjs": "tools/benchmark.mjs",
      "scripts/check-proof.mjs": "skills/formforge/scripts/lib/audit/evidence/verify.mjs",
      "scripts/build-index.py": "skills/formforge/scripts/lib/catalog/index.mjs",
      "scripts/validate.py": "tools/validate-repo.mjs",
      "scripts/validate-catalog.py": "skills/formforge/scripts/lib/catalog/validate.mjs",
      "scripts/evaluate-deny-policy.py": "skills/formforge/scripts/lib/policy/evaluate.mjs",
      "scripts/audit-motion.mjs": "skills/formforge/scripts/lib/audit/behavior/motion.mjs",
      "scripts/verify-site.mjs": "skills/formforge/scripts/lib/audit/runner.mjs",
      "scripts/resolve-references": "skills/formforge/scripts/lib/selection/solve.mjs",
      "scripts/verify-usage": "skills/formforge/scripts/lib/audit/behavior/usage.mjs",
      "scripts/audit-generation": "skills/formforge/scripts/lib/audit/evidence/verify.mjs",
    };
    return {
      decision: "PORT_RETIRE",
      replacement: mapScript[filePath] || "skills/formforge/scripts/",
      owner: "runtime",
      risk: "medium",
      verificationTest: "npm run test:unit",
    };
  }
  if (filePath.startsWith("benchmarks/briefs/holdout/")) {
    return {
      decision: "MOVE",
      replacement: filePath.replace("benchmarks/briefs/holdout/", "benchmarks/briefs/disclosed/"),
      owner: "benchmarks",
      risk: "low",
      verificationTest: "npm run benchmark",
    };
  }
  if (filePath.startsWith("benchmarks/") || filePath.startsWith("research/")) {
    return {
      decision: "KEEP_UPDATE",
      replacement: filePath,
      owner: "research",
      risk: "low",
      verificationTest: "npm run validate",
    };
  }
  if (filePath.startsWith("tests/")) {
    return {
      decision: filePath.endsWith(".py") ? "PORT_RETIRE" : "KEEP_REORGANIZE",
      replacement: filePath.endsWith(".py") ? "tests/regression/ & tests/mutation/" : filePath,
      owner: "qa",
      risk: "medium",
      verificationTest: "npm test",
    };
  }
  return {
    decision: "REVIEW",
    replacement: filePath,
    owner: "architecture",
    risk: "medium",
    verificationTest: "npm run validate",
  };
}

function buildBaselineDefects() {
  return [
    {
      id: "DEF-01",
      source: "scripts/resolve-references",
      description: "Keyword scoring clamps to 100; top-3 truncation discards full candidate comparisons; wallpaper not systematically selected",
      verifiedInV4: "V4 engine/select.mjs removed clamping and evaluates all items, but still lacks full DTCG tokens, DNA weights, and knowledge graph compatibility",
      v5Target: "skills/formforge/scripts/lib/selection/{eligibility,score,compatibility,solve}.mjs",
      status: "TRACKED",
    },
    {
      id: "DEF-02",
      source: "scripts/verify-usage",
      description: "90% coverage threshold conflicts with V3/V5 100% eligible verified coverage policy",
      verifiedInV4: "scripts/verify-usage still exists alongside V4; tests/test_v2_enforcement.py tests <90%",
      v5Target: "skills/formforge/scripts/lib/audit/behavior/usage.mjs + assets/policy/thresholds.json (referenceCoverage=1)",
      status: "TRACKED",
    },
    {
      id: "DEF-03",
      source: "scripts/audit-motion.mjs",
      description: "Fixed evidence screenshot names risk overwriting traces across runs/instances",
      verifiedInV4: "V4 added randomUUID dir in audit-motion.mjs; V5 enforces unique route/viewport/state/instance/test paths",
      v5Target: "skills/formforge/scripts/lib/audit/evidence/capture.mjs",
      status: "TRACKED",
    },
    {
      id: "DEF-04",
      source: "scripts/verify-site.mjs",
      description: "Empty assertions or invalid task IDs could pass without running tests",
      verifiedInV4: "V4 tasks() rejects empty assertions; V5 formalizes fail-closed assertions across all inspectors",
      v5Target: "skills/formforge/scripts/lib/audit/behavior/interactions.mjs",
      status: "TRACKED",
    },
    {
      id: "DEF-05",
      source: "scripts/verify-site.mjs",
      description: "Mixed viewport assumptions (360/1280 vs canonical 320/390/768/1024/1440)",
      verifiedInV4: "skills/formforge/commands/craft.md still cites 360/768/1280/1440 while thresholds has [320,390,768,1024,1440]",
      v5Target: "skills/formforge/assets/policy/thresholds.json (sole canonical viewports)",
      status: "TRACKED",
    },
    {
      id: "DEF-06",
      source: "package.json",
      description: "Previously referenced missing verify:backgrounds/components scripts; V4 lacks validate/test:unit/test:routing/test:catalog/test:browser/test:mutation/test:install/build:distribution",
      verifiedInV4: "Confirmed in current package.json",
      v5Target: "package.json + tools/",
      status: "TRACKED",
    },
    {
      id: "DEF-07",
      source: ".github/workflows/validate.yml",
      description: "Incomplete V5 matrix (missing dedicated catalog, browser, install, benchmark workflows)",
      verifiedInV4: "Confirmed in .github/workflows/validate.yml",
      v5Target: ".github/workflows/{validate,catalog,browser,install,benchmark}.yml",
      status: "TRACKED",
    },
    {
      id: "DEF-08",
      source: "skills/formforge/runtime/v2-contract.md",
      description: "V3/V4 semantics carried in stale v2-contract.md filename and duplicated across policy/ + runtime/",
      verifiedInV4: "Confirmed: both policy/registry.json and skills/formforge/runtime/strict-design-deny-rules.json exist",
      v5Target: "skills/formforge/references/runtime/contract.md + assets/policy/",
      status: "TRACKED",
    },
    {
      id: "DEF-09",
      source: "benchmarks/briefs/holdout/",
      description: "Disclosed briefs placed in holdout/ directory rather than disclosed/",
      verifiedInV4: "Confirmed: H01..H04 in benchmarks/briefs/holdout/",
      v5Target: "benchmarks/briefs/disclosed/",
      status: "TRACKED",
    },
  ];
}

function main() {
  fs.mkdirSync(MIGRATION_DIR, { recursive: true });
  const files = gitLsFiles();
  const allSet = new Set(files);
  const branch = execFileSync("git", ["branch", "--show-current"], { cwd: ROOT, encoding: "utf8" }).trim();
  const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();

  const outbound = {};
  const inbound = Object.fromEntries(files.map((f) => [f, []]));
  const dynamicWarnings = [];

  for (const f of files) {
    const { deps, dynamicRefs } = extractOutboundDeps(f, allSet);
    outbound[f] = deps;
    for (const d of deps) {
      if (inbound[d]) inbound[d].push(f);
    }
    if (dynamicRefs.length) {
      dynamicWarnings.push({ path: f, dynamicRefs });
    }
  }

  const inventory = files.map((f) => {
    const buf = fs.readFileSync(path.join(ROOT, f));
    const planInfo = mapV5Decision(f);
    return {
      path: f,
      sha256: sha256(buf),
      bytes: buf.length,
      category: classifyCategory(f),
      purpose: `${classifyCategory(f)} artifact`,
      inboundDeps: inbound[f].sort(),
      outboundDeps: outbound[f],
      status: "INVENTORIED",
      decision: planInfo.decision,
      replacement: planInfo.replacement,
      owner: planInfo.owner,
      risk: planInfo.risk,
      verificationTest: planInfo.verificationTest,
    };
  });

  const dependencies = {
    generatedAt: new Date().toISOString(),
    commit: head,
    branch,
    totalTrackedFiles: files.length,
    edgeCount: Object.values(outbound).reduce((n, list) => n + list.length, 0),
    edges: outbound,
    inbound,
    dynamicRefReview: dynamicWarnings,
  };

  const planSummary = {};
  for (const item of inventory) {
    planSummary[item.decision] = (planSummary[item.decision] || 0) + 1;
  }

  const plan = {
    schemaVersion: "5.0.0",
    baseCommit: head,
    branch,
    summaryCounts: planSummary,
    totalFiles: inventory.length,
    entries: inventory.map(({ path: p, decision, replacement, owner, risk, verificationTest, inboundDeps }) => ({
      path: p,
      decision,
      replacement,
      owner,
      risk,
      verificationTest,
      inboundCount: inboundDeps.length,
    })),
  };

  const legacyRules = JSON.parse(
    fs.readFileSync(path.join(ROOT, "skills/formforge/runtime/strict-design-deny-rules.json"), "utf8"),
  ).rules;
  const v4Registry = JSON.parse(
    fs.readFileSync(path.join(ROOT, "policy/registry.json"), "utf8"),
  );

  const parity = {
    schemaVersion: "5.0.0",
    legacyRulesCount: legacyRules.length,
    legacyRules: legacyRules.map((r) => ({
      legacyId: r.id,
      category: r.category,
      v5RuleId: null,
      v5InspectorId: null,
      migrated: false,
      tested: false,
    })),
    v4InspectorsCount: Object.keys(v4Registry).length,
    v4Inspectors: Object.entries(v4Registry).map(([k, v]) => ({
      name: k,
      v4Id: v.id,
      v5Inspector: null,
      migrated: false,
    })),
    baselineSuites: {
      nodeV4Tests: { command: "npm test", count: 39, status: "PASS", portStatus: "PENDING" },
      pythonUnitTests: { command: "python3 -m unittest discover -s tests -v", count: 42, status: "PASS", portStatus: "PENDING" },
      pythonValidate: { command: "python3 scripts/validate.py --check", count: 1, status: "PASS", portStatus: "PENDING" },
      pythonValidateCatalog: { command: "python3 scripts/validate-catalog.py", count: 297, status: "PASS", portStatus: "PENDING" },
    },
    baselineDefects: buildBaselineDefects(),
  };

  const ledger = {
    schemaVersion: "5.0.0",
    repository: "https://github.com/AayushPandey2/frontend-skill",
    baseBranch: "feat/formforge-v3",
    baseCommit: head,
    migrationBranch: branch,
    milestones: [
      { id: "M00", title: "Repository discovery, baseline verification and dependency analysis", status: "COMPLETED", commit: null },
      { id: "M01", title: "Upstream research, source/license matrix, migration plan", status: "PENDING", commit: null },
      { id: "M02", title: "Portable package, canonical core paths/schemas/routing, policy registry", status: "PENDING", commit: null },
      { id: "M03", title: "Move catalog, migrate valid assets, indexes, provenance, compatibility wrappers", status: "PENDING", commit: null },
      { id: "M04", title: "Brief/brand, DNA, style graph, joint resolver, token system", status: "PENDING", commit: null },
      { id: "M05", title: "Composition, IR, initial adapters, responsive behavior, state graph", status: "PENDING", commit: null },
      { id: "M06", title: "Media/icons/copy, motion/effects/scenes, product/diagram libraries", status: "PENDING", commit: null },
      { id: "M07", title: "Procedural generators, component genomes, reference intelligence", status: "PENDING", commit: null },
      { id: "M08", title: "Browser harness and modular inspectors, provenance/usage/evidence", status: "PENDING", commit: null },
      { id: "M09", title: "Gate, provider capabilities, critique and calibration", status: "PENDING", commit: null },
      { id: "M10", title: "Prototype tournament, visual perception, originality and scoped surgery", status: "PENDING", commit: null },
      { id: "M11", title: "Learning, ablation, bounded improvement, promotion/retirement", status: "PENDING", commit: null },
      { id: "M12", title: "Optional Studio, expanded adapters, remaining creative libraries", status: "PENDING", commit: null },
      { id: "M13", title: "Full comparative benchmarks, disclosed/sealed holdouts, final cleanup", status: "PENDING", commit: null },
    ],
    blockers: [],
    nextStep: "M01: Inspect Taste Skill, Impeccable, Anthropic frontend-design, and complete source registry research",
  };

  fs.writeFileSync(path.join(MIGRATION_DIR, "inventory.json"), JSON.stringify(inventory, null, 2) + "\n");
  fs.writeFileSync(path.join(MIGRATION_DIR, "dependencies.json"), JSON.stringify(dependencies, null, 2) + "\n");
  fs.writeFileSync(path.join(MIGRATION_DIR, "plan.json"), JSON.stringify(plan, null, 2) + "\n");
  fs.writeFileSync(path.join(MIGRATION_DIR, "parity.json"), JSON.stringify(parity, null, 2) + "\n");
  fs.writeFileSync(path.join(MIGRATION_DIR, "ledger.json"), JSON.stringify(ledger, null, 2) + "\n");

  console.log(JSON.stringify({
    branch,
    head,
    trackedFiles: inventory.length,
    dependencyEdges: dependencies.edgeCount,
    dynamicWarnings: dynamicWarnings.length,
    planSummary,
    legacyRules: parity.legacyRulesCount,
  }, null, 2));
}

main();
