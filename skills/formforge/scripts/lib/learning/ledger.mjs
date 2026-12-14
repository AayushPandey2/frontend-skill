import fs from "node:fs";
import path from "node:path";
import { ensureDir } from "../core/io.mjs";
import { assertSchema } from "../core/schema.mjs";

/**
 * Append-only experiment ledger. Preserves failed, reverted, and quarantined records.
 */
export function appendExperimentLedger(ledgerPath, record) {
  const valid = assertSchema("experiment", record, "experiment-ledger-entry");
  const abs = path.resolve(ledgerPath);
  ensureDir(path.dirname(abs));
  fs.appendFileSync(abs, JSON.stringify(valid) + "\n", "utf8");
  return { path: abs, id: valid.id, outcome: valid.outcome, promotionDecision: valid.promotionDecision };
}

export function readExperimentLedger(ledgerPath) {
  const abs = path.resolve(ledgerPath);
  if (!fs.existsSync(abs)) return [];
  return fs
    .readFileSync(abs, "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}
