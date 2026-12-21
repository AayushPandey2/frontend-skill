#!/usr/bin/env node
/**
 * Formforge v6.0.0-rc.1 standalone install helper and isolated install smoke runner.
 *
 * - Node.js >=18.18.0 compatible (uses fileURLToPath, zero import.meta.dirname).
 * - Preserves installSkill and uninstallSkill exports for compatibility.
 * - Exports runInstallSmoke() and runs it when invoked directly without --target.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  DIST_SCHEMA_VERSION,
  EXCLUDED_NAMES,
  REQUIRED_PORTABLE_FILES,
  buildDistribution,
} from "./build-distribution.mjs";

const TOOL_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TOOL_DIR, "..");
const DEFAULT_SRC = path.join(REPO_ROOT, "skills/formforge");
const MANIFEST_NAME = ".formforge-install-manifest.json";

function shaFile(filePath) {
  return createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function isExcludedEntry(name) {
  return EXCLUDED_NAMES.has(name) || name.endsWith(".tmp") || name.endsWith(".test.mjs");
}

function collectFiles(dir, relBase = "") {
  const out = [];
  for (const name of fs.readdirSync(dir).sort()) {
    if (isExcludedEntry(name)) continue;
    const full = path.join(dir, name);
    const rel = relBase ? `${relBase}/${name}` : name;
    const st = fs.lstatSync(full);
    if (st.isSymbolicLink()) {
      throw new Error(`Symlink forbidden in install tree: ${rel}`);
    }
    if (st.isDirectory()) {
      out.push(...collectFiles(full, rel));
    } else if (st.isFile()) {
      out.push({ src: full, rel });
    }
  }
  return out;
}

function snapshotTreeSha256(rootDir, relBase = "", map = {}) {
  for (const name of fs.readdirSync(rootDir).sort()) {
    const full = path.join(rootDir, name);
    const rel = relBase ? `${relBase}/${name}` : name;
    const st = fs.lstatSync(full);
    if (st.isSymbolicLink()) {
      map[rel] = `symlink:${fs.readlinkSync(full)}`;
    } else if (st.isDirectory()) {
      snapshotTreeSha256(full, rel, map);
    } else if (st.isFile()) {
      map[rel] = shaFile(full);
    }
  }
  return map;
}

function findForbiddenInTree(rootDir, relBase = "", found = []) {
  for (const name of fs.readdirSync(rootDir).sort()) {
    const full = path.join(rootDir, name);
    const rel = relBase ? `${relBase}/${name}` : name;
    if (name === "node_modules" || name === "package-lock.json") {
      found.push(rel);
      continue;
    }
    const st = fs.lstatSync(full);
    if (st.isDirectory()) {
      findForbiddenInTree(full, rel, found);
    }
  }
  return found;
}

function createSmokeFixtureProject(projectDir) {
  fs.mkdirSync(path.join(projectDir, "src"), { recursive: true });
  fs.writeFileSync(
    path.join(projectDir, "package.json"),
    JSON.stringify(
      {
        name: "smoke-fixture-app",
        version: "1.0.0",
        dependencies: {
          react: "^18.2.0",
        },
      },
      null,
      2,
    ),
    "utf8",
  );
  fs.writeFileSync(
    path.join(projectDir, "src/styles.css"),
    `:root {\n  --color-bg: #ffffff;\n  --color-ink: #111827;\n  --color-accent: #2563eb;\n  --font-sans: "Inter", system-ui, sans-serif;\n}\nbody {\n  background: var(--color-bg);\n  color: var(--color-ink);\n  font-family: var(--font-sans);\n}\n`,
    "utf8",
  );
  fs.writeFileSync(
    path.join(projectDir, "src/App.jsx"),
    `export function App() {\n  return <main><h1>Smoke Fixture</h1></main>;\n}\n`,
    "utf8",
  );

  const smokeDirection = {
    schemaVersion: "1.0.0",
    projectIdentity: {
      name: "Smoke Fixture App",
      domain: "b2b-saas",
      productType: "Web Application",
      primaryRegister: "product-led",
    },
    explorationScope: "greenfield",
    budgetMode: "tight",
    tightBudgetReason: "Automated clean-room installation smoke check.",
    brandSpine: {
      identity: "Smoke Fixture — Minimal verification surface",
      audience: "Engineers verifying clean-room installation",
      attributes: ["crisp", "reliable", "accessible"],
      creativeConcept: "Structured Swiss grid with high-contrast ink",
      visualPrinciples: ["Clarity over ornament"],
      typography: { display: "Instrument Serif", body: "Inter", mono: "JetBrains Mono" },
      color: {
        strategy: "Neutral light canvas with cobalt primary accent",
        primary: "#1d4ed8",
        neutral: "#f8fafc",
        preserveExisting: false,
        existingBrandColors: [],
      },
      geometry: "crisp 4px corners",
      imagery: "product UI screenshots",
      motion: "subtle transitions under 180ms",
    },
    baseDimensions: {
      density: "balanced",
      editorialCharacter: "medium",
      immersion: "functional",
      expressiveness: "restrained",
      operationalEfficiency: "standard",
      geometryRegime: "crisp",
      mediaProminence: "balanced",
      motionIntensity: "tier-1",
    },
    candidateConcepts: [
      {
        id: "concept-smoke",
        name: "Smoke Editorial",
        summary: "Clean single-column editorial structure",
        creativeRationale: "Minimal verifiable baseline.",
        structuralProfile: {
          primaryLayoutStrategy: "asymmetric editorial grid",
          sectionSequencing: "hero -> features -> cta",
          informationHierarchy: "clear typographic hierarchy",
          navigationStrategy: "top navigation bar",
          mediaPlacement: "framed product cards",
          typographicHierarchy: "serif display with sans body",
          componentComposition: "hairline borders and clean spacing",
          responsiveBehavior: "single column mobile stack",
          interactionArchitecture: "direct links and buttons",
          motionPhilosophy: "subtle hover micro-interactions",
        },
      },
    ],
    selectedConceptId: "concept-smoke",
    selectionRationale: "Sufficient baseline for clean-room smoke test.",
    rejectedDirections: [],
    selectedReferences: [],
    preservationConstraints: [],
    verificationIntentions: ["Verify WCAG 2.2 AA contrast"],
  };

  const directionInputPath = path.join(projectDir, "smoke-direction-input.json");
  fs.writeFileSync(directionInputPath, `${JSON.stringify(smokeDirection, null, 2)}\n`, "utf8");

  // Minimal valid 1x1 PNG (67 bytes) for clean-room assets audit smoke check
  fs.mkdirSync(path.join(projectDir, "public"), { recursive: true });
  const minimalPng = Buffer.from(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082",
    "hex",
  );
  fs.writeFileSync(path.join(projectDir, "public/hero.png"), minimalPng);

  const smokeVisualManifest = {
    schemaVersion: "1.0.0",
    projectId: "smoke-fixture-app",
    assets: [
      {
        id: "hero-smoke-png",
        category: "image",
        role: "hero-background",
        localPath: "public/hero.png",
        source: {
          type: "user-owned",
          sourceId: "local-smoke",
          sourceUrl: null,
        },
        license: {
          identifier: "MIT",
          tier: "PERMISSIVE_OSS",
          status: "VERIFIED",
          attributionRequired: false,
          attributionText: null,
          intendedUsage: "WEBSITE_ASSET",
        },
        declaredMetadata: {
          format: "png",
          width: 1,
          height: 1,
        },
        usage: {
          routes: ["/"],
          sections: ["hero"],
          decorative: false,
          altText: "Smoke fixture hero visual",
        },
        visualInspectionStatus: "METADATA_ONLY",
        verificationIntentions: ["Verify rendered hero aspect ratio in browser"],
      },
    ],
  };

  const visualManifestPath = path.join(projectDir, "smoke-visual-manifest.json");
  fs.writeFileSync(visualManifestPath, `${JSON.stringify(smokeVisualManifest, null, 2)}\n`, "utf8");

  fs.writeFileSync(
    path.join(projectDir, "index.html"),
    `<!doctype html><html lang="en"><head><title>Smoke Fixture App</title><link rel="stylesheet" href="src/styles.css"></head><body><main><h1>Smoke Fixture</h1><img src="public/hero.png" alt="Smoke fixture hero visual"></main></body></html>\n`,
    "utf8",
  );

  const frameworkProposalPath = path.join(projectDir, "smoke-framework-proposal.json");
  fs.writeFileSync(
    frameworkProposalPath,
    `${JSON.stringify(
      {
        schemaVersion: "1.0.0",
        proposalId: "prop-smoke-framework",
        projectDir,
        experimentId: "smoke-exp",
        variantId: "var-framework",
        patchability: "FRAMEWORK_SOURCE",
        eligibleForAutoApply: false,
        targets: [],
        builderHandoff: {
          required: true,
          patchability: "FRAMEWORK_SOURCE",
          reason: "Component framework source edits require builder handoff.",
        },
      },
      null,
      2,
    )}\n`,
    "utf8",
  );

  return { directionInputPath, visualManifestPath, frameworkProposalPath };
}

export function installSkill({ sourceDir = DEFAULT_SRC, targetDir, dryRun = false } = {}) {
  if (!targetDir) throw new Error("targetDir is required");
  const absTarget = path.resolve(targetDir);
  const absSource = path.resolve(sourceDir);
  const list = collectFiles(absSource);

  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      targetDir: absTarget,
      plannedCount: list.length,
      plannedFiles: list.map((x) => x.rel),
    };
  }

  const copied = [];
  try {
    fs.mkdirSync(absTarget, { recursive: true });
    for (const item of list) {
      const dst = path.join(absTarget, item.rel);
      const dstResolved = path.resolve(dst);
      if (!dstResolved.startsWith(absTarget + path.sep)) {
        throw new Error(`Refusing path outside targetDir: ${item.rel}`);
      }
      fs.mkdirSync(path.dirname(dstResolved), { recursive: true });
      fs.copyFileSync(item.src, dstResolved);
      copied.push({ path: item.rel, sha256: shaFile(dstResolved) });
    }
    const manifest = {
      schemaVersion: DIST_SCHEMA_VERSION,
      installedAt: new Date().toISOString(),
      targetDir: absTarget,
      files: copied,
    };
    fs.writeFileSync(path.join(absTarget, MANIFEST_NAME), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
    return { ok: true, dryRun: false, targetDir: absTarget, installedCount: copied.length };
  } catch (err) {
    for (const c of copied) {
      fs.rmSync(path.join(absTarget, c.path), { force: true });
    }
    throw err;
  }
}

export function uninstallSkill(targetDir) {
  const absTarget = path.resolve(targetDir);
  const manifestPath = path.join(absTarget, MANIFEST_NAME);
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`No install manifest found at ${manifestPath}`);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  let removed = 0;
  for (const f of manifest.files || []) {
    const p = path.resolve(absTarget, f.path);
    if (!p.startsWith(absTarget + path.sep)) continue;
    if (fs.existsSync(p)) {
      fs.rmSync(p, { force: true });
      removed += 1;
    }
  }
  fs.rmSync(manifestPath, { force: true });
  return { ok: true, removedCount: removed, targetDir: absTarget };
}

/**
 * End-to-end isolated installation smoke test for Formforge v6.0.0-rc.1.
 * Builds portable distribution into a temp dir, extracts tarball outside the repo
 * with zero node_modules, executes ff.mjs (help, version, doctor, route, extract,
 * direction validate, tokens generate, tokens verify, discover search, assets, verify,
 * handoff, unknown-cmd) against a temp fixture project, verifies installed skill tree
 * SHA-256 immutability, and cleans up temp dirs.
 */
export async function runInstallSmoke() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "formforge-alpha7-smoke-"));
  const distTempDir = path.join(tmpRoot, "dist");
  const installTempDir = path.join(tmpRoot, "installed");
  const fixtureDir = path.join(tmpRoot, "fixture-project");
  const errors = [];
  const checks = [];

  try {
    fs.mkdirSync(distTempDir, { recursive: true });
    fs.mkdirSync(installTempDir, { recursive: true });
    const { directionInputPath, visualManifestPath, frameworkProposalPath } = createSmokeFixtureProject(fixtureDir);

    // 1. Build portable distribution into temp dir
    const distManifest = buildDistribution({ outDir: distTempDir, createTarball: true });
    if (!distManifest.tarball?.filename) {
      errors.push("buildDistribution did not produce a tarball");
      return { ok: false, milestone: "v6.0.0-rc.1", errors, checks };
    }
    const tarballPath = path.join(distTempDir, distManifest.tarball.filename);

    // 2. Extract tarball into clean isolated temp dir outside repo
    const extractRes = spawnSync("tar", ["-xzf", tarballPath, "-C", installTempDir], {
      encoding: "utf8",
    });
    if (extractRes.status !== 0) {
      errors.push(`Tarball extraction failed: ${extractRes.stderr || extractRes.stdout}`);
      return { ok: false, milestone: "v6.0.0-rc.1", errors, checks };
    }

    const installedSkillDir = path.join(installTempDir, "formforge-skill");
    if (!fs.existsSync(installedSkillDir)) {
      errors.push("Extracted tarball missing formforge-skill/ directory");
      return { ok: false, milestone: "v6.0.0-rc.1", errors, checks };
    }

    // 3. Verify zero node_modules / package-lock.json
    const forbidden = findForbiddenInTree(installedSkillDir);
    if (forbidden.length > 0) {
      errors.push(`Forbidden files found in installed skill: ${forbidden.join(", ")}`);
    } else {
      checks.push({ name: "zero_forbidden_artifacts", ok: true });
    }

    // 4. Verify required files
    const missingReq = REQUIRED_PORTABLE_FILES.filter(
      (rel) => !fs.existsSync(path.join(installedSkillDir, rel)),
    );
    if (missingReq.length > 0) {
      errors.push(`Missing required files in installed skill: ${missingReq.join(", ")}`);
    } else {
      checks.push({ name: "required_files_present", ok: true, count: REQUIRED_PORTABLE_FILES.length });
    }

    // 5. Record SHA-256 snapshot before CLI execution
    const snapshotBefore = snapshotTreeSha256(installedSkillDir);
    const extractedFileCount = Object.keys(snapshotBefore).length;

    // Import validateEnvelope & detectBrowser from the installed portable skill itself
    const { validateEnvelope } = await import(
      pathToFileURL(path.join(installedSkillDir, "scripts/lib/core/schema.mjs")).href
    );
    const { detectBrowser } = await import(
      pathToFileURL(path.join(installedSkillDir, "scripts/lib/doctor/env-check.mjs")).href
    );
    const browserAvailable = Boolean(detectBrowser()?.executablePath);
    const ffBin = path.join(installedSkillDir, "scripts/ff.mjs");
    const generatedDtcgPath = path.join(fixtureDir, ".formforge/generated-tokens/tokens.dtcg.json");
    const stylesShaBefore = shaFile(path.join(fixtureDir, "src/styles.css"));
    const appShaBefore = shaFile(path.join(fixtureDir, "src/App.jsx"));

    // 6. Execute CLI smoke cases from isolated fixture CWD
    const cases = [
      {
        name: "cli_help",
        args: ["--help"],
        expectedExit: 0,
        assertEnvelope: (env) => {
          if (env.ok !== true) return "Expected ok=true";
          if (env.command !== "help") return `Expected command="help", got ${env.command}`;
          if (!Array.isArray(env.data?.commands) || env.data.commands.length !== 9) {
            return `Expected 9 commands in help, got ${env.data?.commands?.length}`;
          }
          const impl = env.data.commands.filter((c) => c.availability === "IMPLEMENTED").map((c) => c.name).sort();
          if (impl.join(",") !== "assets,direction,discover,doctor,extract,handoff,route,tokens,verify") {
            return `Expected all 9 commands implemented, got ${impl.join(",")}`;
          }
          return null;
        },
      },
      {
        name: "cli_version",
        args: ["--version"],
        expectedExit: 0,
        assertEnvelope: (env) => {
          if (env.ok !== true) return "Expected ok=true";
          if (env.command !== "version") return `Expected command="version", got ${env.command}`;
          if (env.data?.version !== "6.0.0-rc.1") {
            return `Expected version="6.0.0-rc.1", got ${env.data?.version}`;
          }
          return null;
        },
      },
      {
        name: "cli_doctor",
        args: ["doctor", "--project", fixtureDir],
        expectedExit: 0,
        assertEnvelope: (env) => {
          if (env.ok !== true) return "Expected ok=true";
          if (env.command !== "doctor") return `Expected command="doctor", got ${env.command}`;
          if (env.data?.mandatoryOk !== true) return "Expected doctor mandatoryOk=true";
          if (env.data?.commands?.direction !== "IMPLEMENTED") return "Expected doctor commands.direction=IMPLEMENTED";
          if (env.data?.commands?.assets !== "IMPLEMENTED") return "Expected doctor commands.assets=IMPLEMENTED";
          if (env.data?.commands?.verify !== "IMPLEMENTED") return "Expected doctor commands.verify=IMPLEMENTED";
          if (env.data?.commands?.handoff !== "IMPLEMENTED") return "Expected doctor commands.handoff=IMPLEMENTED";
          if (env.data?.commandOperations?.verify?.exportPatch !== "IMPLEMENTED") {
            return "Expected doctor commandOperations.verify.exportPatch=IMPLEMENTED";
          }
          if (env.data?.commandOperations?.handoff?.applyPatch !== "IMPLEMENTED") {
            return "Expected doctor commandOperations.handoff.applyPatch=IMPLEMENTED";
          }
          if (env.data?.commandOperations?.handoff?.init !== "IMPLEMENTED") {
            return "Expected doctor commandOperations.handoff.init=IMPLEMENTED";
          }
          if (env.data?.commandOperations?.handoff?.evaluate !== "IMPLEMENTED") {
            return "Expected doctor commandOperations.handoff.evaluate=IMPLEMENTED";
          }
          if (env.data?.commandOperations?.handoff?.resume !== "IMPLEMENTED") {
            return "Expected doctor commandOperations.handoff.resume=IMPLEMENTED";
          }
          if (!Array.isArray(env.data?.optionalMediaProviders)) return "Expected doctor optionalMediaProviders array";
          return null;
        },
      },
      {
        name: "cli_route",
        args: ["route", "--intent", "Build a premium SaaS landing page", "--project", fixtureDir],
        expectedExit: 0,
        assertEnvelope: (env) => {
          if (env.ok !== true) return "Expected ok=true";
          if (env.command !== "route") return `Expected command="route", got ${env.command}`;
          const payload = env.offloaded && env.artifactPath
            ? JSON.parse(fs.readFileSync(path.resolve(fixtureDir, env.artifactPath), "utf8"))
            : env.data;
          const initialReads = payload?.contextPlan?.initialReads || [];
          const conditionalReads = payload?.contextPlan?.conditionalReads || [];
          if (initialReads.length === 0) return "Expected non-empty initialReads from route";
          for (const item of [...initialReads, ...conditionalReads]) {
            const refPath = typeof item === "string" ? item : item?.path;
            if (!fs.existsSync(path.join(installedSkillDir, refPath))) {
              return `Route returned nonexistent reference path inside extracted skill: ${refPath}`;
            }
          }
          return null;
        },
      },
      {
        name: "cli_extract",
        args: ["extract", "--project", fixtureDir],
        expectedExit: 0,
        assertEnvelope: (env) => {
          if (env.ok !== true) return "Expected ok=true";
          if (env.command !== "extract") return `Expected command="extract", got ${env.command}`;
          const designDoc = path.join(fixtureDir, ".formforge/extracted-design/DESIGN.md");
          const jsonArtifact = path.join(fixtureDir, ".formforge/artifacts/extracted-design.json");
          if (!fs.existsSync(designDoc)) return `Missing extracted DESIGN.md at ${designDoc}`;
          if (!fs.existsSync(jsonArtifact)) return `Missing extracted JSON artifact at ${jsonArtifact}`;
          return null;
        },
      },
      {
        name: "cli_direction_validate",
        args: ["direction", "validate", "--input", directionInputPath, "--project", fixtureDir],
        expectedExit: 0,
        assertEnvelope: (env) => {
          if (env.ok !== true) return "Expected ok=true";
          if (env.command !== "direction") return `Expected command="direction", got ${env.command}`;
          if (env.data?.subcommand !== "validate" || env.data?.valid !== true) {
            return `Expected valid direction manifest, got ${JSON.stringify(env.data)}`;
          }
          return null;
        },
      },
      {
        name: "cli_tokens_generate",
        args: ["tokens", "generate", "--seed", "#1d4ed8", "--project", fixtureDir],
        expectedExit: 0,
        assertEnvelope: (env) => {
          if (env.ok !== true) return "Expected ok=true";
          if (env.command !== "tokens") return `Expected command="tokens", got ${env.command}`;
          if (!fs.existsSync(generatedDtcgPath)) return `Missing generated tokens.dtcg.json at ${generatedDtcgPath}`;
          if (!fs.existsSync(path.join(fixtureDir, ".formforge/generated-tokens/tokens.css"))) return "Missing tokens.css";
          if (!fs.existsSync(path.join(fixtureDir, ".formforge/generated-tokens/tokens.tailwind.css"))) return "Missing tokens.tailwind.css";
          return null;
        },
      },
      {
        name: "cli_tokens_verify",
        args: ["tokens", "verify", "--input", generatedDtcgPath, "--project", fixtureDir],
        expectedExit: 0,
        assertEnvelope: (env) => {
          if (env.ok !== true) return "Expected ok=true";
          if (env.command !== "tokens") return `Expected command="tokens", got ${env.command}`;
          const payload = env.offloaded && env.artifactPath
            ? JSON.parse(fs.readFileSync(path.resolve(fixtureDir, env.artifactPath), "utf8"))
            : env.data;
          if (payload?.ok !== true) return `Expected tokens verify ok=true, got ${JSON.stringify(payload)}`;
          return null;
        },
      },
      {
        name: "cli_discover_search",
        args: ["discover", "search", "--query", "editorial hero", "--project", fixtureDir],
        expectedExit: 0,
        assertEnvelope: (env) => {
          if (env.ok !== true) return "Expected ok=true";
          if (env.command !== "discover") return `Expected command="discover", got ${env.command}`;
          const payload = env.offloaded && env.artifactPath
            ? JSON.parse(fs.readFileSync(path.resolve(fixtureDir, env.artifactPath), "utf8"))
            : env.data;
          const results = payload?.results || [];
          if (!Array.isArray(results) || results.length === 0) {
            return "Expected non-empty local discover search results";
          }
          return null;
        },
      },
      {
        name: "cli_assets_audit",
        args: ["assets", "audit", "--manifest", visualManifestPath, "--project", fixtureDir],
        expectedExit: 0,
        assertEnvelope: (env) => {
          if (env.ok !== true) return "Expected ok=true";
          if (env.command !== "assets audit") return `Expected command="assets audit", got ${env.command}`;
          const payload = env.offloaded && env.artifactPath
            ? JSON.parse(fs.readFileSync(path.resolve(fixtureDir, env.artifactPath), "utf8"))
            : env.data;
          if (payload?.summary?.ok !== true) {
            return `Expected assets audit summary.ok=true, got ${JSON.stringify(payload?.summary)}`;
          }
          return null;
        },
      },
      {
        name: "cli_verify_static_only",
        args: ["verify", "--static-only", "--project", fixtureDir, "--sarif"],
        expectedExit: 0,
        assertEnvelope: (env) => {
          if (env.ok !== true) return "Expected verify static-only ok=true";
          if (env.command !== "verify") return `Expected command="verify", got ${env.command}`;
          const payload = env.offloaded && env.artifactPath
            ? JSON.parse(fs.readFileSync(path.resolve(fixtureDir, env.artifactPath), "utf8"))
            : env.data;
          if (payload?.verificationTier !== "static-only") {
            return `Expected verificationTier="static-only", got ${payload?.verificationTier}`;
          }
          if (!payload?.sarifPath || !fs.existsSync(payload.sarifPath)) {
            return `Expected sarifPath to exist on disk, got ${payload?.sarifPath}`;
          }
          return null;
        },
      },
      browserAvailable
        ? {
            name: "cli_verify_contact_sheet",
            args: ["verify", "--dir", fixtureDir, "--contact-sheet", "--project", fixtureDir],
            expectedExit: 0,
            assertEnvelope: (env) => {
              if (env.ok !== true) return "Expected verify contact-sheet ok=true";
              if (env.command !== "verify") return `Expected command="verify", got ${env.command}`;
              const payload = env.offloaded && env.artifactPath
                ? JSON.parse(fs.readFileSync(path.resolve(fixtureDir, env.artifactPath), "utf8"))
                : env.data;
              if (!payload?.contactSheetPath || !fs.existsSync(payload.contactSheetPath)) {
                return `Expected contactSheetPath to exist on disk, got ${payload?.contactSheetPath}`;
              }
              return null;
            },
          }
        : {
            name: "cli_verify_contact_sheet",
            args: ["verify", "--contact-sheet", "--static-only", "--project", fixtureDir],
            expectedExit: 2,
            assertEnvelope: (env) => {
              if (env.ok !== false) return "Expected ok=false";
              if (env.data?.error?.code !== "BAD_ARGS") {
                return `Expected error.code="BAD_ARGS", got ${env.data?.error?.code}`;
              }
              return null;
            },
          },
      {
        name: "cli_handoff_init",
        args: ["handoff", "init", "--intent", "Build a smoke fixture landing page", "--project", fixtureDir],
        expectedExit: 0,
        assertEnvelope: (env) => {
          if (env.ok !== true) return "Expected ok=true for handoff init";
          if (env.command !== "handoff") return `Expected command="handoff", got ${env.command}`;
          if (env.data?.subcommand !== "init") return `Expected subcommand="init", got ${env.data?.subcommand}`;
          if (!env.data?.executionMode) return "Expected honest executionMode field on handoff init";
          return null;
        },
      },
      {
        name: "cli_handoff_status",
        args: ["handoff", "status", "--project", fixtureDir],
        expectedExit: 0,
        assertEnvelope: (env) => {
          if (env.ok !== true) return "Expected ok=true for handoff status";
          if (env.data?.subcommand !== "status") return `Expected subcommand="status", got ${env.data?.subcommand}`;
          return null;
        },
      },
      {
        name: "cli_handoff_checkpoint",
        args: ["handoff", "checkpoint", "--label", "smoke", "--project", fixtureDir],
        expectedExit: 0,
        assertEnvelope: (env) => {
          if (env.ok !== true) return "Expected ok=true for handoff checkpoint";
          if (!env.data?.checkpointId) return "Expected checkpointId from handoff checkpoint";
          return null;
        },
      },
      {
        name: "cli_handoff_resume",
        args: ["handoff", "resume", "--project", fixtureDir],
        expectedExit: 0,
        assertEnvelope: (env) => {
          if (env.ok !== true) return "Expected ok=true for handoff resume";
          const payload = env.offloaded && env.artifactPath
            ? JSON.parse(fs.readFileSync(path.resolve(fixtureDir, env.artifactPath), "utf8"))
            : env.data;
          if (!payload?.recovery) return "Expected recovery diagnostics from handoff resume";
          return null;
        },
      },
      {
        name: "cli_handoff_budget",
        args: ["handoff", "budget", "--project", fixtureDir],
        expectedExit: 0,
        assertEnvelope: (env) => {
          if (env.ok !== true) return "Expected ok=true for handoff budget";
          const payload = env.offloaded && env.artifactPath
            ? JSON.parse(fs.readFileSync(path.resolve(fixtureDir, env.artifactPath), "utf8"))
            : env.data;
          if (payload?.measuredConsumption?.modelInputTokens !== "UNAVAILABLE") {
            return "Expected unavailable modelInputTokens to be reported as UNAVAILABLE, not 0";
          }
          return null;
        },
      },
      {
        name: "cli_handoff_stop",
        args: ["handoff", "stop", "--state", "PARTIALLY_COMPLETE", "--reason", "Smoke complete", "--project", fixtureDir],
        expectedExit: 0,
        assertEnvelope: (env) => {
          if (env.ok !== true) return "Expected ok=true for handoff stop";
          if (env.data?.state !== "PARTIALLY_COMPLETE") return `Expected PARTIALLY_COMPLETE, got ${env.data?.state}`;
          return null;
        },
      },
      {
        name: "cli_handoff_apply_patch",
        args: ["handoff", "apply-patch", frameworkProposalPath, "--project", fixtureDir],
        expectedExit: 1,
        assertEnvelope: (env) => {
          if (env.ok !== false) return "Expected ok=false for ineligible FRAMEWORK_SOURCE proposal";
          if (env.command !== "handoff") return `Expected command="handoff", got ${env.command}`;
          if (env.data?.status !== "FRAMEWORK_SOURCE") {
            return `Expected status="FRAMEWORK_SOURCE", got ${env.data?.status}`;
          }
          if (env.data?.mutated !== false) {
            return `Expected mutated=false, got ${env.data?.mutated}`;
          }
          if (shaFile(path.join(fixtureDir, "src/styles.css")) !== stylesShaBefore) {
            return "src/styles.css mutated during rejected apply-patch";
          }
          if (shaFile(path.join(fixtureDir, "src/App.jsx")) !== appShaBefore) {
            return "src/App.jsx mutated during rejected apply-patch";
          }
          return null;
        },
      },
      {
        name: "cli_unknown_cmd",
        args: ["unknown-cmd"],
        expectedExit: 2,
        assertEnvelope: (env) => {
          if (env.ok !== false) return "Expected ok=false";
          if (env.data?.error?.code !== "BAD_ARGS") {
            return `Expected error.code="BAD_ARGS", got ${env.data?.error?.code}`;
          }
          return null;
        },
      },
    ];

    for (const tc of cases) {
      const res = spawnSync(process.execPath, [ffBin, ...tc.args], {
        cwd: fixtureDir,
        encoding: "utf8",
      });
      if (res.error) {
        errors.push(`${tc.name}: spawn failed: ${res.error.message}`);
        checks.push({ name: tc.name, ok: false, error: res.error.message });
        continue;
      }

      const rawStdout = (res.stdout || "").trim();
      const lines = rawStdout ? rawStdout.split("\n") : [];
      if (lines.length !== 1) {
        const msg = `${tc.name}: expected 1 JSON line on stdout, got ${lines.length}`;
        errors.push(msg);
        checks.push({ name: tc.name, ok: false, exitCode: res.status, error: msg });
        continue;
      }

      let env;
      try {
        env = JSON.parse(lines[0]);
      } catch (e) {
        const msg = `${tc.name}: invalid JSON on stdout: ${e.message}`;
        errors.push(msg);
        checks.push({ name: tc.name, ok: false, exitCode: res.status, error: msg });
        continue;
      }

      const validation = validateEnvelope(env);
      if (!validation.valid) {
        const msg = `${tc.name}: invalid Envelope v1.1.0: ${JSON.stringify(validation.errors)}`;
        errors.push(msg);
        checks.push({ name: tc.name, ok: false, exitCode: res.status, error: msg });
        continue;
      }

      if (res.status !== tc.expectedExit || env.exitCode !== res.status) {
        const msg = `${tc.name}: exit code mismatch (child=${res.status}, envelope=${env.exitCode}, expected=${tc.expectedExit})`;
        errors.push(msg);
        checks.push({ name: tc.name, ok: false, exitCode: res.status, error: msg });
        continue;
      }

      const customErr = tc.assertEnvelope(env);
      if (customErr) {
        errors.push(`${tc.name}: ${customErr}`);
        checks.push({ name: tc.name, ok: false, exitCode: res.status, error: customErr });
        continue;
      }

      checks.push({
        name: tc.name,
        ok: true,
        exitCode: res.status,
        command: env.command,
        schemaVersion: env.schemaVersion,
      });
    }

    // 7. Verify installed skill directory SHA-256 snapshot is unchanged
    const snapshotAfter = snapshotTreeSha256(installedSkillDir);
    const beforeKeys = Object.keys(snapshotBefore).sort();
    const afterKeys = Object.keys(snapshotAfter).sort();
    let immutable = beforeKeys.length === afterKeys.length;
    if (immutable) {
      for (const key of beforeKeys) {
        if (snapshotBefore[key] !== snapshotAfter[key]) {
          immutable = false;
          errors.push(`Installed skill file mutated during CLI execution: ${key}`);
        }
      }
    } else {
      errors.push(
        `Installed skill file count changed during CLI execution (${beforeKeys.length} -> ${afterKeys.length})`,
      );
    }
    checks.push({ name: "installed_skill_immutability", ok: immutable, fileCount: extractedFileCount });

    return {
      ok: errors.length === 0,
      milestone: "v6.0.0-rc.1",
      version: distManifest.version,
      tarball: distManifest.tarball,
      extractedFileCount,
      immutable,
      checks,
      errors,
    };
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

function isDirectExecution() {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isDirectExecution()) {
  const args = process.argv.slice(2);
  const flag = (name) => {
    const idx = args.indexOf(name);
    return idx >= 0 && args[idx + 1] && !args[idx + 1].startsWith("--") ? args[idx + 1] : null;
  };
  const target = flag("--target");
  if (target) {
    if (args.includes("--uninstall")) {
      console.log(JSON.stringify(uninstallSkill(target), null, 2));
    } else {
      console.log(JSON.stringify(installSkill({ targetDir: target, dryRun: args.includes("--dry-run") }), null, 2));
    }
  } else {
    const result = await runInstallSmoke();
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.ok ? 0 : 1);
  }
}
