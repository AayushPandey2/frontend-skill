#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { sha256 } from "../skills/formforge/scripts/lib/core/hash.mjs";
import { ensureDir, readJson, writeJsonAtomic } from "../skills/formforge/scripts/lib/core/io.mjs";
import { evaluateCohortDiversity } from "../skills/formforge/scripts/lib/originality/diversity.mjs";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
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

export async function runBenchmarkSuite({ quick = false, outDir = path.join(REPO_ROOT, ".formforge/v5/benchmarks/latest") } = {}) {
  const manifest = readJson(path.join(REPO_ROOT, "benchmarks/briefs/cohort-manifest.json"));
  const v4Summary = readJson(path.join(REPO_ROOT, "benchmarks/v4/summary.json"));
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

    perBuild.push({
      id: entry.id,
      stack: chosenStack,
      split: entry.split,
      holdoutStatus: entry.holdout_status,
      briefSha256: actualHash,
      buildDigest: gateDoc.digests?.build || null,
      decision: gateDoc.decision,
      pipelineOk,
      deterministicFails: detFails,
      usageCoverage: usageDoc.coverage,
      avgTransferBytes: avgBytes,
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
            outcome: parsed.record.outcome,
            delta: parsed.record.metrics.delta,
          });
        }
      }
    }
  }

  const diversity = evaluateCohortDiversity(fingerprints);
  const totalBuilds = perBuild.length;
  const totalFails = perBuild.reduce((s, b) => s + b.deterministicFails, 0);
  const allUsageFull = perBuild.every((b) => b.usageCoverage === 1);
  const medianBytes = [...perBuild].map((b) => b.avgTransferBytes).sort((a, b) => a - b)[Math.floor(totalBuilds / 2)] || 0;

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
    cohortDiversity: diversity,
    comparators: {
      formforgeV4Baseline: {
        source: "benchmarks/v4/summary.json",
        builds: v4Summary.results?.c?.builds || 24,
        v4MedianBytes: v4Summary.results?.c?.medianBytes || null,
        deltasFromV4: "V5 adds 28 modular audit inspectors, full-pool joint beam selection, DTCG token resolver, >=4px applicable geometry AST check, 100% usage coverage enforcement, Ed25519 review verification, and cryptographic gate seals.",
      },
      tasteSkillPinned: {
        commit: "952435f63acece7d2fcb4b4d3c1786c1c43603e0",
        source: "research/competitor-analysis.md",
        blindHumanPreferenceRate: "PENDING_EXTERNAL_BLIND_EVALUATION",
        note: "Deterministic pipeline parity and structural diversity measured directly; human/external blind win-rate vs Taste Skill requires external human/model evaluators scoring blinded screenshot pairs.",
      },
    },
    builds: perBuild,
  };

  writeJsonAtomic(path.join(REPO_ROOT, "benchmarks/baselines/v5-benchmark-summary.json"), v5Summary);
  writeJsonAtomic(path.join(REPO_ROOT, "research/experiments/v5-ablation-summary.json"), {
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
