#!/usr/bin/env node
/**
 * Release-readiness verification tool for Formforge v6.0.0-rc.1.
 *
 * Evaluates 6 explicit gates without auto-rubber-stamping RC.1 READY FOR REVIEW
 * when platforms, multimodal visual evaluation, external competitors, or real user studies remain unverified.
 * Pure ESM, Node.js >=18.18.0 compatible (uses fileURLToPath(import.meta.url)).
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const CREDENTIAL_PATTERNS = [
  { label: "private-key-header", re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { label: "aws-access-key", re: /\bAKIA[0-9A-Z]{16}\b/ },
  { label: "stripe-live-key", re: /\bsk_live_[A-Za-z0-9]{16,}\b/ },
  { label: "github-token", re: /\b(?:ghp_|gho_)[A-Za-z0-9]{20,}\b/ },
  { label: "google-api-key", re: /\bAIza[0-9A-Za-z_-]{30,}\b/ },
];

function readJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(REPO_ROOT, relPath), "utf8"));
}

function scanDirectoryForSecrets(absDir, findings) {
  if (!fs.existsSync(absDir)) return;
  for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
    if (["node_modules", ".git", "dist", ".formforge", "baselines"].includes(entry.name)) continue;
    const full = path.join(absDir, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      scanDirectoryForSecrets(full, findings);
    } else if (entry.isFile() && /\.(?:mjs|js|json|md|html|css|txt)$/.test(entry.name)) {
      const stat = fs.statSync(full);
      if (stat.size > 512_000) continue;
      const text = fs.readFileSync(full, "utf8");
      for (const pat of CREDENTIAL_PATTERNS) {
        if (pat.re.test(text)) {
          findings.push({ file: path.relative(REPO_ROOT, full), pattern: pat.label });
        }
      }
    }
  }
}

function findStrayTempFiles(absDir, hits) {
  if (!fs.existsSync(absDir)) return;
  for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git") continue;
    const full = path.join(absDir, entry.name);
    if (entry.isDirectory()) {
      findStrayTempFiles(full, hits);
    } else if (/\.(?:tmp|bak|orig|swp)$/i.test(entry.name) || entry.name === ".DS_Store") {
      hits.push(path.relative(REPO_ROOT, full));
    }
  }
}

function main() {
  const rootPkg = readJson("package.json");
  const skillPkg = readJson("skills/formforge/package.json");
  const qualityGates = readJson("skills/formforge/assets/policy/quality-gates.json");
  const expectedVersion = rootPkg.version;

  const gates = {};
  const blockers = [];
  const caveats = [];

  // 1. Functional readiness
  const valRun = spawnSync(process.execPath, [path.join(REPO_ROOT, "tools/validate-repo.mjs")], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    timeout: 20_000,
  });
  let valJson = null;
  try {
    valJson = JSON.parse(valRun.stdout);
  } catch {
    valJson = null;
  }
  const ffVerRun = spawnSync(process.execPath, [path.join(REPO_ROOT, "skills/formforge/scripts/ff.mjs"), "--version"], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    timeout: 10_000,
  });
  let ffVerJson = null;
  try {
    ffVerJson = JSON.parse(ffVerRun.stdout);
  } catch {
    ffVerJson = null;
  }
  const funcOk = Boolean(valRun.status === 0 && valJson?.ok && ffVerRun.status === 0 && ffVerJson?.data?.version === expectedVersion);
  gates.functionalReadiness = {
    status: funcOk ? "PASS" : "FAIL",
    validateRepoOk: Boolean(valJson?.ok),
    validateChecksPassed: valJson?.checksPassed ?? 0,
    cliVersion: ffVerJson?.data?.version ?? null,
    expectedVersion,
  };
  if (!funcOk) blockers.push("Functional readiness failed: validate-repo or ff --version did not match expected version.");

  // 2. Quality readiness (regression corpus + historical beta.1 preserved + beta.2 baseline)
  const corpusPath = path.join(REPO_ROOT, "benchmarks/regression-corpus/manifest.json");
  const beta1Path = path.join(REPO_ROOT, "benchmarks/baselines/v6-beta1-summary.json");
  const beta2Path = path.join(REPO_ROOT, "benchmarks/baselines/v6-beta2-summary.json");
  const corpus = fs.existsSync(corpusPath) ? JSON.parse(fs.readFileSync(corpusPath, "utf8")) : null;
  const beta1 = fs.existsSync(beta1Path) ? JSON.parse(fs.readFileSync(beta1Path, "utf8")) : null;
  const beta2 = fs.existsSync(beta2Path) ? JSON.parse(fs.readFileSync(beta2Path, "utf8")) : null;
  const corpusCount = Array.isArray(corpus?.cases) ? corpus.cases.length : 0;
  const qualityOk = corpusCount >= 8 && Boolean(beta1) && Boolean(beta2) && beta2.status === "COMPLETED";
  gates.qualityReadiness = {
    status: qualityOk ? "PASS" : "FAIL",
    regressionCorpusCases: corpusCount,
    beta1BaselinePreserved: Boolean(beta1),
    beta2BaselinePresent: Boolean(beta2),
    beta2MeanOverallScore: beta2?.summary?.meanOverallScore ?? null,
    beta2VisualEvaluationStatus: beta2?.summary?.visualEvaluationStatus ?? "UNAVAILABLE",
  };
  if (!qualityOk) blockers.push("Quality readiness incomplete: regression corpus or baseline summaries missing/incomplete.");
  if (beta2?.summary?.visualEvaluationStatus === "UNAVAILABLE") {
    caveats.push("Multimodal visual quality evaluation remains UNAVAILABLE (no external visual critic run executed).");
  }
  caveats.push("External SaaS/IDE competitor comparisons remain UNAVAILABLE_IN_LOCAL_ENV; only Formforge vs generic baseline fixture ran locally.");

  // 3. Compatibility readiness
  gates.compatibilityReadiness = {
    status: "PARTIAL_VERIFIED",
    verified: {
      platform: process.platform,
      arch: process.arch,
      nodeVersion: process.version,
      shell: process.env.SHELL || "unknown",
    },
    unverified: [
      "macOS (darwin/arm64, darwin/x64)",
      "Windows (win32/x64)",
      "Node.js 18.18.x, 20.x, 22.x (only current runtime tested)",
    ],
  };
  caveats.push("Cross-platform coverage verified only on current Linux host and Node runtime; macOS, Windows, and older Node LTS lines are UNVERIFIED.");

  // 4. Security readiness
  const secretFindings = [];
  scanDirectoryForSecrets(path.join(REPO_ROOT, "skills/formforge"), secretFindings);
  scanDirectoryForSecrets(path.join(REPO_ROOT, "benchmarks/lib"), secretFindings);
  scanDirectoryForSecrets(path.join(REPO_ROOT, "tools"), secretFindings);

  const isolationSrc = fs.readFileSync(path.join(REPO_ROOT, "benchmarks/lib/isolation.mjs"), "utf8");
  const runnerSrc = fs.readFileSync(path.join(REPO_ROOT, "benchmarks/lib/runner.mjs"), "utf8");
  const errorsSrc = fs.readFileSync(path.join(REPO_ROOT, "skills/formforge/scripts/lib/core/errors.mjs"), "utf8");
  const backendSrc = fs.readFileSync(path.join(REPO_ROOT, "skills/formforge/scripts/lib/verify/backend.mjs"), "utf8");

  const evaluatorsSrc = fs.readFileSync(path.join(REPO_ROOT, "benchmarks/lib/evaluators.mjs"), "utf8");
  const reporterSrc = fs.readFileSync(path.join(REPO_ROOT, "benchmarks/lib/reporter.mjs"), "utf8");
  const distSkillDir = path.join(REPO_ROOT, "dist/formforge-skill");
  const distPathLeaks = [];
  if (fs.existsSync(distSkillDir)) {
    const scanLeaks = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) scanLeaks(full);
        else if (entry.isFile() && /\.(?:mjs|js|json|md|html|css|txt)$/.test(entry.name)) {
          const stat = fs.statSync(full);
          if (stat.size > 512_000) continue;
          const txt = fs.readFileSync(full, "utf8");
          if (/\/(?:home|Users)\/[A-Za-z0-9._-]+\//.test(txt)) {
            distPathLeaks.push(path.relative(distSkillDir, full));
          }
        }
      }
    };
    scanLeaks(distSkillDir);
    scanDirectoryForSecrets(distSkillDir, secretFindings);
  }
  const symlinkGuard = isolationSrc.includes("realpathSync");
  const runIdGuard = runnerSrc.includes("validateRunId");
  const secretRedactionGuard = errorsSrc.includes("redactSensitiveText");
  const urlCredsGuard = backendSrc.includes("parsedEntryUrl.username || parsedEntryUrl.password");
  const overflowCaseGuard = evaluatorsSrc.includes(".toLowerCase().includes(\"overflow\")");
  const htmlXssGuard = reporterSrc.includes("escapeHtml(s.width)") && reporterSrc.includes("escapeHtml(r.initialDefects.total)");
  const securityOk = secretFindings.length === 0 && distPathLeaks.length === 0 && symlinkGuard && runIdGuard && secretRedactionGuard && urlCredsGuard && overflowCaseGuard && htmlXssGuard;
  gates.securityReadiness = {
    status: securityOk ? "PASS" : "FAIL",
    secretFindings,
    distPathLeaks,
    guards: { symlinkGuard, runIdGuard, secretRedactionGuard, urlCredsGuard, overflowCaseGuard, htmlXssGuard },
  };
  if (!securityOk) blockers.push("Security readiness failed: missing guard or secret pattern detected.");

  // 5. Documentation & examples readiness
  const requiredDocs = [
    "README.md",
    "CHANGELOG.md",
    "docs/getting-started.md",
    "docs/architecture.md",
    "docs/development.md",
    "docs/distribution.md",
    "docs/release.md",
    { path: "docs/qualification-report.md", requireVersion: false },
    "docs/releases/v6.0.0-rc.1-manifest.json",
    "docs/releases/v6.0.0-rc.1-notes.md",
    "benchmarks/protocol.md",
    "examples/README.md",
    "skills/formforge/SKILL.md",
  ];
  const docChecks = requiredDocs.map((entry) => {
    const rel = typeof entry === "string" ? entry : entry.path;
    const requireVersion = typeof entry === "string" ? true : entry.requireVersion !== false;
    const abs = path.join(REPO_ROOT, rel);
    const exists = fs.existsSync(abs);
    const mentionsVersion = exists ? fs.readFileSync(abs, "utf8").includes(expectedVersion) : false;
    return { path: rel, exists, requireVersion, mentionsVersion };
  });
  const docsOk = docChecks.every((d) => d.exists && (!d.requireVersion || d.mentionsVersion));
  gates.documentationReadiness = {
    status: docsOk ? "PASS" : "FAIL",
    docs: docChecks,
  };
  if (!docsOk) blockers.push("Documentation readiness failed: one or more docs missing or do not reference current version.");

  // 6. Release integrity + agentskills.io frontmatter + clean fixtures
  const strayFiles = [];
  findStrayTempFiles(path.join(REPO_ROOT, "skills/formforge"), strayFiles);
  const fixturesRoot = path.join(REPO_ROOT, "benchmarks/fixtures");
  const strayFixtureWorkspaces = [];
  if (fs.existsSync(fixturesRoot)) {
    const walkFixtures = (d) => {
      for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const full = path.join(d, entry.name);
        if (entry.name === ".formforge") strayFixtureWorkspaces.push(path.relative(REPO_ROOT, full));
        else walkFixtures(full);
      }
    };
    walkFixtures(fixturesRoot);
  }
  const skillMd = fs.readFileSync(path.join(REPO_ROOT, "skills/formforge/SKILL.md"), "utf8");
  const fmMatch = skillMd.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const fm = fmMatch ? fmMatch[1] : "";
  const agentSkillsFields = {
    name: /^name:\s*\S+/m.test(fm),
    version: /^version:\s*"?6\.0\.0-rc\.1"?/m.test(fm),
    description: /^description:\s*\S+/m.test(fm),
    license: /^license:\s*\S+/m.test(fm),
    compatibility: /^compatibility:\s*\S+/m.test(fm),
  };
  const agentSkillsValid = Object.values(agentSkillsFields).every(Boolean);
  const versionsAligned =
    rootPkg.version === expectedVersion &&
    skillPkg.version === expectedVersion &&
    qualityGates.schemaVersion === expectedVersion &&
    ffVerJson?.data?.version === expectedVersion;
  const distTarball = path.join(REPO_ROOT, `dist/formforge-skill-${expectedVersion}.tgz`);
  const distManifestPath = path.join(REPO_ROOT, "dist/manifest.json");
  const distSumsPath = path.join(REPO_ROOT, "dist/SHA256SUMS");
  const distArtifactsPresent = fs.existsSync(distTarball) && fs.existsSync(distManifestPath) && fs.existsSync(distSumsPath);
  const integrityOk = versionsAligned && strayFiles.length === 0 && strayFixtureWorkspaces.length === 0 && agentSkillsValid && distArtifactsPresent;
  gates.releaseIntegrity = {
    status: integrityOk ? "PASS" : "FAIL",
    versions: {
      rootPkg: rootPkg.version,
      skillPkg: skillPkg.version,
      qualityGates: qualityGates.schemaVersion,
      cliVersion: ffVerJson?.data?.version ?? null,
    },
    agentSkillsFrontmatter: agentSkillsFields,
    distArtifactsPresent,
    strayTempFiles: strayFiles,
    strayFixtureWorkspaces,
  };
  if (!integrityOk) blockers.push("Release integrity failed: version mismatch, invalid SKILL.md frontmatter, missing dist RC artifacts, stray temp files, or stray fixture .formforge dirs found.");

  // Final conservative RC.1 status — never claim RC.1 READY FOR REVIEW with unverified areas
  caveats.push("Cold-start onboarding was validated via SIMULATED_COLD_START (no external human participant study was conducted).");
  let decision;
  if (blockers.length > 0) {
    decision = "RC.1 NOT READY";
  } else if (caveats.length > 0) {
    decision = "RC.1 CONDITIONALLY READY";
  } else {
    decision = "RC.1 READY FOR REVIEW";
  }

  const report = {
    ok: blockers.length === 0,
    version: expectedVersion,
    decision,
    timestamp: new Date().toISOString(),
    gates,
    blockers,
    caveats,
  };

  console.log(JSON.stringify(report, null, 2));
  process.exit(blockers.length === 0 ? 0 : 1);
}

main();
