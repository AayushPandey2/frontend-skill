#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");

export function evaluateReleaseReadiness() {
  const parity = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "research/migration/parity.json"), "utf8"));
  const benchPath = path.join(REPO_ROOT, "benchmarks/baselines/v5-benchmark-summary.json");
  const bench = fs.existsSync(benchPath) ? JSON.parse(fs.readFileSync(benchPath, "utf8")) : null;

  const blockers = [];
  const limitations = [];

  const unmigrated = parity.legacyRules.filter((r) => !r.migrated || !r.tested);
  if (unmigrated.length > 0) {
    blockers.push(`${unmigrated.length} legacy rules not yet migrated/tested`);
  }
  if (!bench) {
    blockers.push("Missing benchmarks/baselines/v5-benchmark-summary.json");
  } else {
    if (bench.counts.deterministicFailures > 0) {
      blockers.push(`${bench.counts.deterministicFailures} deterministic benchmark failures remain`);
    }
    if (!bench.usageCoverageAllOne) {
      blockers.push("Usage coverage below 100% in benchmark cohort");
    }
    if (bench.counts.acceptedExternal === 0) {
      limitations.push("Independent external human/model blind aesthetic evaluation is pending outside this sandboxed environment.");
    }
    if (String(bench.cohortHoldoutLabel || "").includes("DISCLOSED_EVALUATION")) {
      limitations.push("Repository holdout briefs H01..H04 were authored prior to V5 rebuild and are labeled DISCLOSED_EVALUATION; unseen external holdout briefs remain pending.");
    }
  }

  let status = "ACCEPTED";
  if (blockers.length > 0) status = "REJECTED";
  else if (limitations.length > 0) status = "ACCEPTED_WITH_LIMITATIONS";

  return {
    schemaVersion: "5.0.0",
    status,
    blockers,
    limitations,
    benchmarkCounts: bench?.counts || null,
    parityCount: `${parity.legacyRules.filter((r) => r.migrated && r.tested).length}/${parity.legacyRules.length}`,
  };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("promote-release.mjs")) {
  const res = evaluateReleaseReadiness();
  console.log(JSON.stringify(res, null, 2));
  if (res.status === "REJECTED" || res.status === "BLOCKED") {
    process.exit(1);
  }
}
