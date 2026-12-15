#!/usr/bin/env node
/**
 * Thin provider hook adapter for Formforge.
 * Delegates directly to canonical lifecycle/gate freshness checks without separate pass rules.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { projectWorkspaceDir } from "./lib/core/paths.mjs";
import { readJson } from "./lib/core/io.mjs";
import { verifyStoredGate } from "./lib/lifecycle/gate.mjs";
import { detectProvider, getProviderSpec } from "./lib/providers/detect.mjs";
import { formatClaudeHook } from "./lib/providers/claude.mjs";
import { formatCodexHook } from "./lib/providers/codex.mjs";
import { formatManualGateResponse } from "./lib/providers/manual.mjs";

function readStdinEvent() {
  if (process.stdin.isTTY) return {};
  try {
    const raw = fs.readFileSync(0, "utf8").trim();
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function evaluateHook(projectRoot, env = process.env, event = {}) {
  const provider = detectProvider(env);
  const spec = getProviderSpec(provider);
  if (event?.stop_hook_active === true) {
    return { provider, hookSupport: spec.hookSupport, decision: "STOP_HOOK_ACTIVE_BYPASS", output: null, exitCode: 0 };
  }
  const ws = projectWorkspaceDir(projectRoot);
  const statePath = path.join(ws, "state.json");

  if (!fs.existsSync(statePath)) {
    return { provider, hookSupport: spec.hookSupport, decision: "NOT_ACTIVE", output: null, exitCode: 0 };
  }

  const state = readJson(statePath);
  const activeRunId = state.activeRunId;
  if (!activeRunId) {
    return { provider, hookSupport: spec.hookSupport, decision: "NOT_ACTIVE", output: null, exitCode: 0 };
  }

  // Recomputes cryptographic digests live so post-acceptance source/policy edits invalidate old seals
  const gateResult = verifyStoredGate(projectRoot, activeRunId);

  if (provider === "claude") {
    return { provider, hookSupport: spec.hookSupport, decision: gateResult.decision, output: formatClaudeHook(gateResult), exitCode: 0 };
  }
  if (provider === "codex") {
    return { provider, hookSupport: spec.hookSupport, decision: gateResult.decision, output: formatCodexHook(gateResult), exitCode: 0 };
  }
  const manual = formatManualGateResponse(gateResult);
  return { provider, hookSupport: spec.hookSupport, decision: gateResult.decision, output: manual, exitCode: manual.exitCode };
}

const isEntrypoint =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntrypoint) {
  const event = readStdinEvent();
  const projectArg = path.resolve(process.argv[2] || event.cwd || process.cwd());
  const res = evaluateHook(projectArg, process.env, event);
  if (res.output) {
    console.log(JSON.stringify(res.output));
  }
  process.exit(res.exitCode);
}
