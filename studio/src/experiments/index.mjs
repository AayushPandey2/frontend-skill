import fs from "node:fs";
import path from "node:path";
import { readExperimentLedger } from "../../../skills/formforge/scripts/lib/learning/ledger.mjs";

const REPO_ROOT = path.resolve(import.meta.dirname, "../../..");

export function loadStudioExperiments() {
  const summaryPath = path.join(REPO_ROOT, "benchmarks/baselines/v5-benchmark-summary.json");
  const ledgerPath = path.join(REPO_ROOT, ".formforge/v5/experiments/ledger.jsonl");
  return {
    v5BaselineSummary: fs.existsSync(summaryPath) ? JSON.parse(fs.readFileSync(summaryPath, "utf8")) : null,
    experimentRecords: fs.existsSync(ledgerPath) ? readExperimentLedger(ledgerPath) : [],
  };
}
