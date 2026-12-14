import fs from "node:fs";
import path from "node:path";
import { getThresholds } from "../core/config.mjs";
import { readJson, writeJsonAtomic } from "../core/io.mjs";
import { runDir } from "../core/paths.mjs";
import { writeProjectState } from "./state.mjs";

export function beginRepairRound(projectRoot, runId, reason = "Repairing failed audit checks") {
  const thresholds = getThresholds();
  const maxRounds = thresholds.maximumRepairRounds;
  const rDir = runDir(projectRoot, runId);
  const gatePath = path.join(rDir, "gate.json");
  const currentGate = fs.existsSync(gatePath) ? readJson(gatePath) : { round: 0, state: "REJECTED" };
  const nextRound = Number(currentGate.round || 0) + 1;

  if (nextRound > maxRounds) {
    return {
      allowed: false,
      exhausted: true,
      currentRound: Number(currentGate.round || 0),
      maxRounds,
      reason: `Maximum repair rounds (${maxRounds}) reached; report unresolved failures instead of looping`,
    };
  }

  writeProjectState(projectRoot, { activeRunId: runId, state: "REPAIRING" });
  if (fs.existsSync(gatePath)) {
    writeJsonAtomic(gatePath, {
      ...currentGate,
      state: "REPAIRING",
      round: nextRound,
      reasons: [...(currentGate.reasons || []), `Repair round ${nextRound}: ${reason}`],
      updatedAt: new Date().toISOString(),
    });
  }

  return {
    allowed: true,
    exhausted: false,
    round: nextRound,
    maxRounds,
  };
}
