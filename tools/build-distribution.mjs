#!/usr/bin/env node
/**
 * Formforge v6.0.0-rc.1 portable skill distribution builder.
 *
 * - Node.js >=18.18.0 compatible (uses fileURLToPath, zero import.meta.dirname).
 * - Packages skills/formforge/ into dist/formforge-skill/, reproducible
 *   dist/formforge-skill-6.0.0-rc.1.tgz, dist/manifest.json, and dist/SHA256SUMS.
 */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const TOOL_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TOOL_DIR, "..");
const SKILL_SRC = path.join(REPO_ROOT, "skills/formforge");
const DIST_ROOT = path.join(REPO_ROOT, "dist");

export const DIST_SCHEMA_VERSION = "6.0.0-rc.1";

export const EXCLUDED_NAMES = new Set([
  "node_modules",
  "package-lock.json",
  ".DS_Store",
  "__pycache__",
  ".formforge",
  ".alpha1-evidence",
  ".alpha2-evidence",
  ".alpha3-evidence",
  ".alpha4-evidence",
  ".alpha5-evidence",
  ".alpha6-evidence",
  ".alpha7-evidence",
  "dist",
  "gallery.html",
  "tests",
  "formforge-takeover-audit",
]);

export const EXCLUDED_REL_PATHS = new Set([
  "scripts/formforge.mjs",
  "scripts/hook.mjs",
  "scripts/lib/core/config.mjs",
  "scripts/lib/core/hash.mjs",
  "scripts/lib/core/logging.mjs",
  "scripts/lib/tokens/export.mjs",
  "scripts/lib/tokens/geometry.mjs",
  "scripts/lib/tokens/materials.mjs",
  "scripts/lib/tokens/palette.mjs",
  "scripts/lib/tokens/spacing.mjs",
  "scripts/lib/tokens/type.mjs",
  "assets/policy/capabilities.json",
  "assets/policy/compatibility.json",
  "assets/policy/profiles.json",
  "assets/policy/promotion.json",
  "assets/policy/rubric.json",
  "assets/policy/rules.json",
  "assets/policy/thresholds.json",
  "assets/schemas/brief.schema.json",
  "assets/schemas/catalog-item.schema.json",
  "assets/schemas/concepts.schema.json",
  "assets/schemas/design-dna.schema.json",
  "assets/schemas/design-ir.schema.json",
  "assets/schemas/experiment.schema.json",
  "assets/schemas/findings.schema.json",
  "assets/schemas/gate.schema.json",
  "assets/schemas/inventory.schema.json",
  "assets/schemas/policy.schema.json",
  "assets/schemas/review.schema.json",
  "assets/schemas/routing.schema.json",
  "assets/schemas/selection.schema.json",
  "assets/schemas/usage.schema.json",
]);

export const EXCLUDED_REL_PREFIXES = [
  "scripts/lib/catalog/",
  "scripts/lib/choreography/",
  "scripts/lib/compiler/",
  "scripts/lib/composition/",
  "scripts/lib/experimentation/",
  "scripts/lib/intelligence/",
  "scripts/lib/learning/",
  "scripts/lib/lifecycle/",
  "scripts/lib/originality/",
  "scripts/lib/perception/",
  "scripts/lib/planning/",
  "scripts/lib/policy/",
  "scripts/lib/procedural/",
  "scripts/lib/providers/",
  "scripts/lib/research/",
  "scripts/lib/review/",
  "scripts/lib/routing/",
  "scripts/lib/selection/",
  "scripts/lib/surgery/",
];

export const REQUIRED_PORTABLE_FILES = Object.freeze([
  "SKILL.md",
  "LICENSE",
  "THIRD_PARTY_NOTICES.md",
  "package.json",
  "scripts/ff.mjs",
  "scripts/lib/core/paths.mjs",
  "scripts/lib/core/io.mjs",
  "scripts/lib/core/contract.mjs",
  "scripts/lib/core/args.mjs",
  "scripts/lib/core/schema.mjs",
  "scripts/lib/core/errors.mjs",
  "scripts/lib/doctor/env-check.mjs",
  "scripts/lib/route/project-inspector.mjs",
  "scripts/lib/route/classifier.mjs",
  "scripts/lib/extract/design-doc.mjs",
  "scripts/lib/direction/diverger.mjs",
  "scripts/lib/direction/composer.mjs",
  "scripts/lib/tokens/oklch.mjs",
  "scripts/lib/tokens/contrast.mjs",
  "scripts/lib/tokens/typography.mjs",
  "scripts/lib/tokens/history.mjs",
  "scripts/lib/tokens/dtcg.mjs",
  "scripts/lib/discover/local-bm25.mjs",
  "scripts/lib/discover/live-fetch.mjs",
  "scripts/lib/discover/principle-record.mjs",
  "scripts/lib/assets/magic-bytes.mjs",
  "scripts/lib/assets/license-gate.mjs",
  "scripts/lib/assets/media-audit.mjs",
  "scripts/lib/verify/backend.mjs",
  "scripts/lib/verify/probe-v3.mjs",
  "scripts/lib/verify/a11y.mjs",
  "scripts/lib/verify/fonts-cdp.mjs",
  "scripts/lib/verify/perf.mjs",
  "scripts/lib/verify/ruv.mjs",
  "scripts/lib/verify/substance.mjs",
  "scripts/lib/verify/copy-lint.mjs",
  "scripts/lib/verify/sarif.mjs",
  "scripts/lib/verify/contact-sheet.mjs",
  "scripts/lib/handoff/locks.mjs",
  "scripts/lib/handoff/protect.mjs",
  "scripts/lib/handoff/state-machine.mjs",
  "scripts/lib/handoff/queue.mjs",
  "scripts/lib/handoff/budget.mjs",
  "scripts/lib/handoff/controller.mjs",
  "scripts/lib/handoff/session.mjs",
  "scripts/lib/handoff/recovery.mjs",
  "assets/schemas/tool-envelope.schema.json",
  "assets/schemas/design-direction.schema.json",
  "assets/schemas/design-principle.schema.json",
  "assets/schemas/visual-manifest.schema.json",
  "assets/schemas/issue.schema.json",
  "assets/schemas/execution-state.schema.json",
  "assets/schemas/handoff-message.schema.json",
  "assets/policy/providers.json",
  "assets/policy/routing.json",
  "assets/policy/source-registry.json",
  "assets/policy/license-policy.json",
  "assets/policy/quality-gates.json",
  "assets/catalog/index.json",
  "assets/catalog/component-taxonomy.json",
  "assets/fonts/inventory.json",
  "assets/fonts/inter-latin-400-normal.woff2",
  "assets/fonts/inter-latin-600-normal.woff2",
  "assets/fonts/fraunces-latin-400-normal.woff2",
  "assets/fonts/fraunces-latin-600-normal.woff2",
  "assets/fonts/jetbrains-mono-latin-400-normal.woff2",
  "assets/licenses/SIL-OFL-1.1.txt",
  "assets/catalog/patterns/pat-editorial-hero-composition/pattern.json",
  "assets/catalog/patterns/pat-asymmetric-information-hierarchy/pattern.json",
  "assets/catalog/patterns/pat-media-led-storytelling/pattern.json",
  "assets/catalog/patterns/pat-product-centered-presentation/pattern.json",
  "assets/catalog/patterns/pat-dense-operational-workspace/pattern.json",
  "assets/catalog/patterns/pat-reading-focused-documentation/pattern.json",
  "assets/catalog/patterns/pat-layered-imagery/pattern.json",
  "assets/catalog/patterns/pat-structured-negative-space/pattern.json",
  "assets/catalog/patterns/pat-adaptive-card-arrangement/pattern.json",
  "assets/catalog/patterns/pat-split-view-application/pattern.json",
  "assets/catalog/patterns/pat-navigation-composition/pattern.json",
  "assets/catalog/patterns/pat-responsive-layout-transformation/pattern.json",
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
]);

function shaFile(filePath) {
  return createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function isExcludedEntry(name, rel = "") {
  if (EXCLUDED_NAMES.has(name)) return true;
  if (name.endsWith(".tmp") || name.endsWith(".test.mjs")) return true;
  if (rel && (EXCLUDED_REL_PATHS.has(rel) || EXCLUDED_REL_PREFIXES.some((p) => `${rel}/`.startsWith(p) || rel.startsWith(p)))) {
    return true;
  }
  return false;
}

function copyTreeFiltered(srcDir, dstDir, relBase = "", manifest = [], excluded = []) {
  fs.mkdirSync(dstDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir).sort()) {
    const srcPath = path.join(srcDir, entry);
    const dstPath = path.join(dstDir, entry);
    const rel = relBase ? `${relBase}/${entry}` : entry;

    if (isExcludedEntry(entry, rel)) {
      excluded.push({ path: rel, reason: "excluded_pattern" });
      continue;
    }

    const st = fs.lstatSync(srcPath);
    if (st.isSymbolicLink()) {
      excluded.push({ path: rel, reason: "symlink_excluded" });
      continue;
    }

    if (st.isDirectory()) {
      copyTreeFiltered(srcPath, dstPath, rel, manifest, excluded);
    } else if (st.isFile()) {
      fs.copyFileSync(srcPath, dstPath);
      if ((st.mode & 0o111) !== 0) {
        fs.chmodSync(dstPath, st.mode & 0o777);
      }
      manifest.push({
        path: rel,
        sha256: shaFile(dstPath),
        bytes: fs.statSync(dstPath).size,
      });
    }
  }
  return { manifest, excluded };
}

function collectGitProvenance() {
  let sourceCommit = null;
  let workingTreeDirty = null;
  let tarVersion = null;
  try {
    const rev = spawnSync("git", ["rev-parse", "HEAD"], { cwd: REPO_ROOT, encoding: "utf8", timeout: 4000 });
    if (rev.status === 0 && rev.stdout.trim()) sourceCommit = rev.stdout.trim();
    const st = spawnSync("git", ["status", "--porcelain"], { cwd: REPO_ROOT, encoding: "utf8", timeout: 4000 });
    if (st.status === 0) workingTreeDirty = st.stdout.trim().length > 0;
  } catch {
    sourceCommit = null;
    workingTreeDirty = null;
  }
  try {
    const tv = spawnSync("tar", ["--version"], { encoding: "utf8", timeout: 4000 });
    if (tv.status === 0 && tv.stdout) tarVersion = tv.stdout.split(/\r?\n/)[0].trim() || null;
  } catch {
    tarVersion = null;
  }
  return { sourceCommit, workingTreeDirty, tarVersion };
}

export function buildDistribution({ outDir = DIST_ROOT, createTarball = true } = {}) {
  const skillMdPath = path.join(SKILL_SRC, "SKILL.md");
  const skillLines = fs.readFileSync(skillMdPath, "utf8").trimEnd().split(/\r?\n/).length;
  if (skillLines > 60) {
    throw new Error(`SKILL.md exceeds 60 lines (${skillLines})`);
  }

  const pkg = JSON.parse(fs.readFileSync(path.join(SKILL_SRC, "package.json"), "utf8"));
  if (pkg.dependencies && Object.keys(pkg.dependencies).length > 0) {
    throw new Error(`Portable skill package must have zero runtime dependencies (found: ${Object.keys(pkg.dependencies).join(", ")})`);
  }

  const resolvedOut = path.resolve(outDir);
  fs.mkdirSync(resolvedOut, { recursive: true });
  const targetSkillDir = path.join(resolvedOut, "formforge-skill");
  fs.rmSync(targetSkillDir, { recursive: true, force: true });

  const { manifest: files, excluded } = copyTreeFiltered(SKILL_SRC, targetSkillDir);

  const includedSet = new Set(files.map((f) => f.path));
  const missingRequired = REQUIRED_PORTABLE_FILES.filter((req) => !includedSet.has(req));
  if (missingRequired.length > 0) {
    throw new Error(`Missing required portable files in distribution: ${missingRequired.join(", ")}`);
  }

  // Assert zero forbidden or test/evidence leaks in built bundle
  const leaked = files
    .map((f) => f.path)
    .filter(
      (p) =>
        p.includes("node_modules") ||
        p.endsWith("package-lock.json") ||
        p.endsWith("gallery.html") ||
        p.includes(".alpha1-evidence") ||
        p.includes(".alpha2-evidence") ||
        p.includes(".alpha3-evidence") ||
        p.includes(".alpha4-evidence") ||
        p.includes(".alpha5-evidence") ||
        p.includes(".alpha6-evidence") ||
        p.includes(".alpha7-evidence") ||
        p.includes(".formforge/") ||
        p.endsWith(".test.mjs"),
    );
  if (leaked.length > 0) {
    throw new Error(`Forbidden or test/evidence files leaked into distribution: ${leaked.join(", ")}`);
  }

  let tarball = null;
  let reproducibleTarball = false;
  const prov = collectGitProvenance();
  if (createTarball) {
    const tarballName = `${pkg.name}-${pkg.version}.tgz`;
    const tarballPath = path.join(resolvedOut, tarballName);
    fs.rmSync(tarballPath, { force: true });

    // Attempt byte-for-byte reproducible GNU tar + deterministic gzip (zero mtime header, OS=Unix=3)
    const detTar = spawnSync(
      "tar",
      ["--sort=name", "--mtime=@0", "--owner=0", "--group=0", "--numeric-owner", "-cf", "-", "-C", resolvedOut, "formforge-skill"],
      { maxBuffer: 64 * 1024 * 1024 },
    );
    if (detTar.status === 0 && Buffer.isBuffer(detTar.stdout) && detTar.stdout.length > 0) {
      const gz = gzipSync(detTar.stdout, { level: 9 });
      gz[4] = 0;
      gz[5] = 0;
      gz[6] = 0;
      gz[7] = 0;
      gz[9] = 3;
      fs.writeFileSync(tarballPath, gz);
      reproducibleTarball = true;
    } else {
      const tarRes = spawnSync("tar", ["-czf", tarballPath, "-C", resolvedOut, "formforge-skill"], {
        encoding: "utf8",
      });
      if (tarRes.status !== 0) {
        throw new Error(`Failed to create distribution tarball ${tarballName}: ${tarRes.stderr || tarRes.stdout}`);
      }
      reproducibleTarball = false;
    }

    tarball = {
      filename: tarballName,
      bytes: fs.statSync(tarballPath).size,
      sha256: shaFile(tarballPath),
      reproducible: reproducibleTarball,
    };
  }

  const distManifest = {
    schemaVersion: DIST_SCHEMA_VERSION,
    milestone: `v${pkg.version}`,
    name: pkg.name,
    version: pkg.version,
    sourceCommit: prov.sourceCommit,
    workingTreeDirty: prov.workingTreeDirty,
    reproducibleTarball,
    packagingTool: {
      name: "tools/build-distribution.mjs",
      nodeVersion: process.version,
      tarVersion: prov.tarVersion,
    },
    createdAt: new Date().toISOString(),
    skillMdLines: skillLines,
    totalFiles: files.length,
    excludedCount: excluded.length,
    requiredFilesVerified: REQUIRED_PORTABLE_FILES,
    tarball,
    files,
  };

  const manifestPath = path.join(resolvedOut, "manifest.json");
  fs.writeFileSync(manifestPath, `${JSON.stringify(distManifest, null, 2)}\n`, "utf8");

  if (tarball) {
    const manifestSha = shaFile(manifestPath);
    const sums = `${tarball.sha256}  ${tarball.filename}\n${manifestSha}  manifest.json\n`;
    fs.writeFileSync(path.join(resolvedOut, "SHA256SUMS"), sums, "utf8");
  }

  return distManifest;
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
  const m = buildDistribution();
  console.log(
    JSON.stringify(
      {
        ok: true,
        schemaVersion: m.schemaVersion,
        name: m.name,
        version: m.version,
        totalFiles: m.totalFiles,
        excludedCount: m.excludedCount,
        skillMdLines: m.skillMdLines,
        tarball: m.tarball,
      },
      null,
      2,
    ),
  );
}
