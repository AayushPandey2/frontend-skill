import fs from "node:fs";
import path from "node:path";
import { validationFailure } from "../core/errors.mjs";
import { readJson, writeJsonAtomic } from "../core/io.mjs";
import { projectWorkspaceDir } from "../core/paths.mjs";

export const LIFECYCLE_STATES = Object.freeze([
  "NEW",
  "PLANNED",
  "SELECTED",
  "PROTOTYPED",
  "IMPLEMENTING",
  "READY_FOR_AUDIT",
  "AUDITING",
  "REPAIRING",
  "ACCEPTED",
  "ACCEPTED_WITH_LIMITATIONS",
  "REJECTED",
  "BLOCKED",
]);

export const ALLOWED_TRANSITIONS = Object.freeze({
  NEW: ["NEW", "PLANNED", "BLOCKED", "REJECTED"],
  PLANNED: ["PLANNED", "SELECTED", "BLOCKED", "REJECTED"],
  SELECTED: ["SELECTED", "PROTOTYPED", "IMPLEMENTING", "BLOCKED", "REJECTED"],
  PROTOTYPED: ["PROTOTYPED", "IMPLEMENTING", "SELECTED", "BLOCKED", "REJECTED"],
  IMPLEMENTING: ["IMPLEMENTING", "READY_FOR_AUDIT", "AUDITING", "BLOCKED", "REJECTED"],
  READY_FOR_AUDIT: ["READY_FOR_AUDIT", "AUDITING", "BLOCKED", "REJECTED"],
  AUDITING: ["AUDITING", "ACCEPTED", "ACCEPTED_WITH_LIMITATIONS", "REJECTED", "BLOCKED"],
  REPAIRING: ["REPAIRING", "IMPLEMENTING", "READY_FOR_AUDIT", "AUDITING", "BLOCKED", "REJECTED"],
  ACCEPTED: ["ACCEPTED", "AUDITING", "REPAIRING", "BLOCKED", "REJECTED"],
  ACCEPTED_WITH_LIMITATIONS: ["ACCEPTED_WITH_LIMITATIONS", "AUDITING", "REPAIRING", "ACCEPTED", "BLOCKED", "REJECTED"],
  REJECTED: ["REJECTED", "REPAIRING", "IMPLEMENTING", "AUDITING", "BLOCKED"],
  BLOCKED: ["BLOCKED", "AUDITING", "REPAIRING", "IMPLEMENTING", "ACCEPTED", "ACCEPTED_WITH_LIMITATIONS", "REJECTED"],
});

export function assertValidTransition(fromState, toState) {
  if (!LIFECYCLE_STATES.includes(toState)) {
    throw validationFailure(`Unknown lifecycle target state '${toState}'`);
  }
  if (!fromState) return;
  const allowed = ALLOWED_TRANSITIONS[fromState];
  if (!allowed || !allowed.includes(toState)) {
    throw validationFailure(`Illegal lifecycle transition: ${fromState} -> ${toState}`, { fromState, toState });
  }
}

export function readProjectState(projectRoot) {
  const stPath = path.join(projectWorkspaceDir(projectRoot), "state.json");
  if (!fs.existsSync(stPath)) return { schemaVersion: "5.0.0", activeRunId: null, state: "NEW", updatedAt: null };
  return readJson(stPath);
}

export function writeProjectState(projectRoot, patch, opts = {}) {
  const current = readProjectState(projectRoot);
  if (patch.state && !opts.skipTransitionCheck && current.activeRunId === patch.activeRunId) {
    assertValidTransition(current.state, patch.state);
  }
  const next = {
    schemaVersion: "5.0.0",
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  writeJsonAtomic(path.join(projectWorkspaceDir(projectRoot), "state.json"), next);
  return next;
}
