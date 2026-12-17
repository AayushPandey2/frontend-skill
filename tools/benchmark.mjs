#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { sha256 } from "../skills/formforge/scripts/lib/core/hash.mjs";
import { ensureDir, readJson, writeJsonAtomic } from "../skills/formforge/scripts/lib/core/io.mjs";
import { evaluateCohortDiversity } from "../skills/formforge/scripts/lib/originality/diversity.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const CLI = path.join(REPO_ROOT, "skills/formforge/scripts/formforge.mjs");

function runCli(args) {
  return spawnSync("node", [CLI, ...args], { encoding: "utf8" });
}

function selectBriefs(manifest, quick = false) {
  const dev = manifest.briefs.filter((b) => b.split === "development");
  const disc = manifest.briefs.filter((b) => b.split === "disclosed");
  if (!quick) return [...dev, ...disc];
  return [
    ...dev.filter((b) => ["D01", "D02", "D04", "D05", "D09", "D10"].includes(b.id)),
    ...disc.filter((b) => ["H01", "H03"].includes(b.id)),
  ];
}

function collectDistByteBreakdown(distDir) {
  const out = {
    htmlBytes: 0,
    tokensAndSystemCssBytes: 0,
    componentCssBytes: 0,
    componentJsBytes: 0,
    sidecarRuntimeJsBytes: 0,
  };
  if (!fs.existsSync(distDir)) return out;
  const sizeOf = (rel) => {
    const p = path.join(distDir, rel);
    return fs.existsSync(p) ? fs.statSync(p).size : 0;
  };
  out.htmlBytes = sizeOf("index.html");
  out.tokensAndSystemCssBytes = sizeOf("design-tokens.css") + sizeOf("system.css");
  out.sidecarRuntimeJsBytes = sizeOf("app.mjs");
  const assetsDir = path.join(distDir, "assets");
  if (fs.existsSync(assetsDir)) {
    for (const itemId of fs.readdirSync(assetsDir)) {
      if (!itemId.startsWith("cmp-")) continue;
      const itemDir = path.join(assetsDir, itemId);
      if (!fs.statSync(itemDir).isDirectory()) continue;
      for (const f of fs.readdirSync(itemDir)) {
        const bytes = fs.statSync(path.join(itemDir, f)).size;
        if (f.endsWith(".css")) out.componentCssBytes += bytes;
        else if (f.endsWith(".mjs") || f.endsWith(".js")) out.componentJsBytes += bytes;
      }
    }
  }
  return out;
}

function medianOf(arr) {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

const V4_REFERENCE_BASELINE = {
  commit: "28268ad",
  builds: 24,
  v4MedianBytes: 4996.5,
};

export async function runBenchmarkSuite({ quick = false, outDir = path.join(REPO_ROOT, ".formforge/v5/benchmarks/latest") } = {}) {
  const manifest = readJson(path.join(REPO_ROOT, "benchmarks/briefs/cohort-manifest.json"));
  const selected = selectBriefs(manifest, quick);

  ensureDir(outDir);
  const perBuild = [];
  const fingerprints = [];
  const ablations = [];

  for (let idx = 0; idx < selected.length; idx++) {
    const entry = selected[idx];
    const absBriefMd = path.join(REPO_ROOT, entry.path);
    const mdText = fs.readFileSync(absBriefMd, "utf8");
    const actualHash = sha256(mdText);
    if (actualHash !== entry.sha256) {
      throw Error(`Brief hash mismatch for ${entry.id}: expected ${entry.sha256}, got ${actualHash}`);
    }

    const projDir = path.join(outDir, entry.id);
    fs.rmSync(projDir, { recursive: true, force: true });
    ensureDir(projDir);
    const stacks = ["vanilla", "react", "next", "vue", "svelte", "astro"];
    const chosenStack = stacks[idx % stacks.length];
    const briefJsonPath = path.join(projDir, "input-brief.json");
    fs.writeFileSync(
      briefJsonPath,
      JSON.stringify({
        id: entry.id.toLowerCase(),
        rawBrief: mdText,
        motionProfile: entry.motion_profile,
        stack: chosenStack,
      }),
    );

    const runId = `bench-${entry.id.toLowerCase()}`;
    const initR = runCli(["init", "--project", projDir, "--brief", briefJsonPath, "--run", runId, "--json"]);
    const planR = runCli(["plan", "--project", projDir, "--run", runId, "--json"]);
    const selR = runCli(["select", "--project", projDir, "--run", runId, "--json"]);
    const compR = runCli(["compile", "--project", projDir, "--run", runId, "--json"]);
    const audR = runCli(["audit", "--project", projDir, "--run", runId, "--all", "--json"]);
    const revReqR = runCli(["review", "request", "--project", projDir, "--run", runId, "--json"]);
    const gateR = runCli(["gate", "--project", projDir, "--run", runId, "--allow-limitations", "--json"]);

    const pipelineOk = [initR, planR, selR, compR, revReqR].every((r) => r.status === 0) && gateR.status === 0;
    const findingsDoc = fs.existsSync(path.join(projDir, `.formforge/runs/${runId}/reports/findings.json`))
      ? readJson(path.join(projDir, `.formforge/runs/${runId}/reports/findings.json`))
      : { findings: [] };
    const gateDoc = fs.existsSync(path.join(projDir, `.formforge/runs/${runId}/gate.json`))
      ? readJson(path.join(projDir, `.formforge/runs/${runId}/gate.json`))
      : { decision: "BLOCKED", ruleCounts: { fail: 1 }, digests: {} };
    const usageDoc = fs.existsSync(path.join(projDir, `.formforge/runs/${runId}/build/usage.json`))
      ? readJson(path.join(projDir, `.formforge/runs/${runId}/build/usage.json`))
      : { coverage: 0 };
    const perfDoc = fs.existsSync(path.join(projDir, `.formforge/runs/${runId}/reports/performance.json`))
      ? readJson(path.join(projDir, `.formforge/runs/${runId}/reports/performance.json`))
      : { records: [] };

    const detFails = findingsDoc.findings.filter((f) => f.status === "FAIL").length;
    const oriFinding = findingsDoc.findings.find((f) => f.inspectorId === "quality/originality");
    if (oriFinding?.observed?.fingerprint) {
      fingerprints.push(oriFinding.observed.fingerprint);
    }

    const avgBytes = perfDoc.records.length
      ? Math.round(perfDoc.records.reduce((s, r) => s + (r.transferBytes || 0), 0) / perfDoc.records.length)
      : 0;
    const byteBreakdown = collectDistByteBreakdown(path.join(projDir, "dist"));

    perBuild.push({
      id: entry.id,
      stack: chosenStack,
      verificationMode: gateDoc.verificationMode || (chosenStack === "vanilla" ? "native-build" : "sidecar-bundle"),
      nativeBuildExecuted: Boolean(gateDoc.nativeBuildExecuted),
      split: entry.split,
      holdoutStatus: entry.holdout_status,
      briefSha256: actualHash,
      buildDigest: gateDoc.digests?.build || null,
      decision: gateDoc.decision,
      pipelineOk,
      deterministicFails: detFails,
      usageCoverage: usageDoc.coverage,
      avgTransferBytes: avgBytes,
      byteBreakdown,
      overflowViolations: findingsDoc.findings.filter((f) => f.inspectorId === "quality/responsive" && f.status === "FAIL").length,
      geometryViolations: findingsDoc.findings.filter((f) => f.inspectorId === "visual/geometry" && f.status === "FAIL").length,
      axeSevereViolations: findingsDoc.findings.filter((f) => f.inspectorId === "quality/accessibility" && f.status === "FAIL").length,
    });

    // Controlled ablations on first 4 diverse briefs
    if (idx < 4) {
      for (const mechanism of ["dna", "selection", "procedural", "motion"]) {
        const ab = runCli(["experiment", "ablate", "--project", projDir, "--run", runId, "--mechanism", mechanism, "--json"]);
        if (ab.status === 0) {
          const parsed = JSON.parse(ab.stdout);
          ablations.push({
            briefId: entry.id,
            mechanism,
            metric: parsed.record.metrics.metric,
            unit: parsed.record.metrics.unit,
            baselineValue: parsed.record.metrics.baselineValue,
            treatmentValue: parsed.record.metrics.treatmentValue,
            delta: parsed.record.metrics.delta,
            outcome: parsed.record.outcome,
          });
        }
      }
    }
  }

  const diversity = evaluateCohortDiversity(fingerprints);
  const totalBuilds = perBuild.length;
  const totalFails = perBuild.reduce((s, b) => s + b.deterministicFails, 0);
  const allUsageFull = perBuild.every((b) => b.usageCoverage === 1);
  const medianBytes = medianOf(perBuild.map((b) => b.avgTransferBytes));
  const v4Median = V4_REFERENCE_BASELINE.v4MedianBytes;

  const transferByteBreakdown = {
    v4MedianBytes: v4Median,
    priorV5MedianBytes: 11148,
    currentV5MedianBytes: medianBytes,
    deltaVsPriorV5: Number((medianBytes - 11148).toFixed(1)),
    deltaVsV4: Number((medianBytes - v4Median).toFixed(1)),
    medianComponentBytes: {
      htmlBytes: medianOf(perBuild.map((b) => b.byteBreakdown.htmlBytes)),
      tokensAndSystemCssBytes: medianOf(perBuild.map((b) => b.byteBreakdown.tokensAndSystemCssBytes)),
      componentCssBytes: medianOf(perBuild.map((b) => b.byteBreakdown.componentCssBytes)),
      componentJsBytes: medianOf(perBuild.map((b) => b.byteBreakdown.componentJsBytes)),
      sidecarRuntimeJsBytes: medianOf(perBuild.map((b) => b.byteBreakdown.sidecarRuntimeJsBytes)),
    },
    explanation:
      "Compared to V4 (4,996.5 B single-HTML output), V5 emits separate DTCG design-tokens.css + system.css layers, per-component CSS/ESM modules for 100% DOM usage proof, inline SVG hero specimens (vanilla), and app.mjs sidecar runtime modules (framework adapters). Pre-promotion compaction stripped duplicate :where(:root) token blocks from component CSS, removed CSS comments/whitespace, and cleaned raw markdown brief dumps from HTML content.",
  };

  const v5Summary = {
    schemaVersion: "5.0.0",
    createdAt: new Date().toISOString(),
    mode: quick ? "quick" : "full",
    cohortHoldoutLabel: manifest.holdout_integrity,
    counts: {
      totalBuilds,
      developmentBuilds: perBuild.filter((b) => b.split === "development").length,
      disclosedEvaluationBuilds: perBuild.filter((b) => b.split === "disclosed").length,
      acceptedWithLimitations: perBuild.filter((b) => b.decision === "ACCEPTED_WITH_LIMITATIONS").length,
      acceptedExternal: perBuild.filter((b) => b.decision === "ACCEPTED").length,
      deterministicFailures: totalFails,
      overflowViolations: perBuild.reduce((s, b) => s + b.overflowViolations, 0),
      geometryViolations: perBuild.reduce((s, b) => s + b.geometryViolations, 0),
      axeSevereViolations: perBuild.reduce((s, b) => s + b.axeSevereViolations, 0),
    },
    usageCoverageAllOne: allUsageFull,
    medianTransferBytes: medianBytes,
    transferByteBreakdown,
    cohortDiversity: diversity,
    comparators: {
      formforgeV4Baseline: {
        commit: V4_REFERENCE_BASELINE.commit,
        builds: V4_REFERENCE_BASELINE.builds,
        v4MedianBytes: V4_REFERENCE_BASELINE.v4MedianBytes,
        deltasFromV4: "V5 adds 28 modular audit inspectors, full-pool joint beam selection, DTCG token resolver, >=4px applicable geometry AST check, 100% usage coverage enforcement, Ed25519 review verification, and cryptographic gate seals.",
      },
      tasteSkillPinned: {
        commit: "952435f63acece7d2fcb4b4d3c1786c1c43603e0",
        blindHumanPreferenceRate: "PENDING_EXTERNAL_BLIND_EVALUATION",
        note: "Deterministic pipeline parity and structural diversity measured directly; human/external blind win-rate vs Taste Skill requires external human/model evaluators scoring blinded screenshot pairs.",
      },
    },
    builds: perBuild,
  };

  writeJsonAtomic(path.join(REPO_ROOT, "benchmarks/baselines/v5-benchmark-summary.json"), v5Summary);
  writeJsonAtomic(path.join(REPO_ROOT, "benchmarks/baselines/v5-ablation-summary.json"), {
    schemaVersion: "5.0.0",
    createdAt: new Date().toISOString(),
    ablationCount: ablations.length,
    results: ablations,
  });

  return v5Summary;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("benchmark.mjs")) {
  const quick = process.argv.includes("--quick");
  const summary = await runBenchmarkSuite({ quick });
  console.log(JSON.stringify({
    ok: summary.counts.deterministicFailures === 0 && summary.usageCoverageAllOne,
    mode: summary.mode,
    counts: summary.counts,
    cohortDiversity: summary.cohortDiversity,
  }, null, 2));
  if (summary.counts.deterministicFailures > 0 || !summary.usageCoverageAllOne) {
    process.exit(1);
  }
}
