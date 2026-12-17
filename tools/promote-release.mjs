#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadRuleRegistry } from "../skills/formforge/scripts/lib/policy/registry.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

export function evaluateReleaseReadiness() {
  const { bundle, byId, legacyToV5 } = loadRuleRegistry();
  const benchPath = path.join(REPO_ROOT, "benchmarks/baselines/v5-benchmark-summary.json");
  const bench = fs.existsSync(benchPath) ? JSON.parse(fs.readFileSync(benchPath, "utf8")) : null;

  const blockers = [];
  const limitations = [];

  if (legacyToV5.size !== 44) {
    blockers.push(`Expected 44 legacy rules mapped in rules.json, found ${legacyToV5.size}`);
  }
  const missingRules = bundle.rules.filter((r) => !byId.has(r.id));
  if (missingRules.length > 0) {
    blockers.push(`${missingRules.length} rules missing from policy registry`);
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
    const blindEval = bench.comparators?.blindHumanEvaluation || null;
    const blindAccepted = Boolean(blindEval?.meetsAcceptanceProtocol && blindEval?.verifiedEd25519);
    if (!blindAccepted && bench.counts.acceptedExternal === 0) {
      limitations.push("Independent external human/model blind aesthetic evaluation is pending outside this sandboxed environment.");
    }
    if (!blindAccepted && String(bench.cohortHoldoutLabel || "").includes("DISCLOSED_EVALUATION")) {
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
    parityCount: `${legacyToV5.size}/44`,
  };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("promote-release.mjs")) {
  const res = evaluateReleaseReadiness();
  console.log(JSON.stringify(res, null, 2));
  if (res.status === "REJECTED" || res.status === "BLOCKED") {
    process.exit(1);
  }
}
