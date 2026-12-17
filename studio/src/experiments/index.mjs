import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readExperimentLedger } from "../../../skills/formforge/scripts/lib/learning/ledger.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../..");

export function loadStudioExperiments() {
  const summaryPath = path.join(REPO_ROOT, "benchmarks/baselines/v5-benchmark-summary.json");
  const ledgerPath = path.join(REPO_ROOT, ".formforge/v5/experiments/ledger.jsonl");
  return {
    v5BaselineSummary: fs.existsSync(summaryPath) ? JSON.parse(fs.readFileSync(summaryPath, "utf8")) : null,
    experimentRecords: fs.existsSync(ledgerPath) ? readExperimentLedger(ledgerPath) : [],
  };
}
