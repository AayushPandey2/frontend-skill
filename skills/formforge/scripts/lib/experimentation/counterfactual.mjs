import fs from "node:fs";
import path from "node:path";
import { badArgs } from "../core/errors.mjs";
import { ensureDir, readJson, writeJsonAtomic } from "../core/io.mjs";
import { runDir } from "../core/paths.mjs";
import { assertSchema } from "../core/schema.mjs";

function summarizeRun(projectRoot, runId) {
  const rDir = runDir(projectRoot, runId);
  const findingsPath = path.join(rDir, "reports/findings.json");
  const usagePath = path.join(rDir, "build/usage.json");
  const perfPath = path.join(rDir, "reports/performance.json");
  if (!fs.existsSync(findingsPath)) {
    throw badArgs(`Run '${runId}' lacks reports/findings.json; run audit first`);
  }
  const findings = readJson(findingsPath).findings || [];
  const usage = fs.existsSync(usagePath) ? readJson(usagePath) : { coverage: null };
  const perf = fs.existsSync(perfPath) ? readJson(perfPath) : { records: [] };
  const avgBytes = perf.records?.length
    ? Math.round(perf.records.reduce((s, r) => s + (r.transferBytes || 0), 0) / perf.records.length)
    : 0;

  return {
    pass: findings.filter((f) => f.status === "PASS").length,
    fail: findings.filter((f) => f.status === "FAIL").length,
    blocked: findings.filter((f) => f.status === "BLOCKED").length,
    usageCoverage: usage.coverage ?? 0,
    avgTransferBytes: avgBytes,
  };
}

export function compareRuns({ projectRoot, baselineRunId, candidateRunId } = {}) {
  if (!projectRoot || !baselineRunId || !candidateRunId) {
    throw badArgs("experiment compare requires --project PATH --baseline RUN --candidate RUN");
  }
  const absProject = path.resolve(projectRoot);
  const base = summarizeRun(absProject, baselineRunId);
  const cand = summarizeRun(absProject, candidateRunId);

  const failDelta = cand.fail - base.fail;
  const passDelta = cand.pass - base.pass;
  const bytesDelta = cand.avgTransferBytes - base.avgTransferBytes;

  let outcome = "NEUTRAL";
  if (cand.fail > base.fail || cand.usageCoverage < base.usageCoverage) outcome = "REGRESSED";
  else if (cand.fail < base.fail || cand.pass > base.pass || (cand.fail === 0 && cand.blocked < base.blocked)) outcome = "IMPROVED";

  const record = assertSchema(
    "experiment",
    {
      schemaVersion: "5.0.0",
      id: `compare-${baselineRunId}-vs-${candidateRunId}`,
      createdAt: new Date().toISOString(),
      hypothesis: `Candidate run '${candidateRunId}' improves or preserves verified quality relative to baseline '${baselineRunId}'.`,
      fixedInputs: { projectRoot: absProject },
      variable: "run-comparison",
      baselineRef: baselineRunId,
      candidateRef: candidateRunId,
      metrics: { base, cand, deltas: { failDelta, passDelta, bytesDelta } },
      uncertainty: { pairedSampleSize: 1 },
      costs: { bytesDelta },
      artifacts: [`experiments/compare-${baselineRunId}-vs-${candidateRunId}.json`],
      outcome,
      promotionDecision: outcome === "IMPROVED" ? "PROMOTE" : outcome === "REGRESSED" ? "REVERT" : "KEEP_EXPERIMENT",
    },
    "experiments/compare.json",
  );

  const candDir = runDir(absProject, candidateRunId);
  ensureDir(path.join(candDir, "experiments"));
  const outPath = path.join(candDir, `experiments/compare-${baselineRunId}-vs-${candidateRunId}.json`);
  writeJsonAtomic(outPath, record);
  return { ok: true, outPath, record };
}
