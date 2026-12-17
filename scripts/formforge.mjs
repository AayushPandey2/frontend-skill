#!/usr/bin/env node
/**
 * Explicit root CLI forwarder for Formforge v6.0.0-alpha.1.
 * Delegates to skills/formforge/scripts/ff.mjs#runCli with structured error fallback.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runCli } from "../skills/formforge/scripts/ff.mjs";
import { EXIT_CODES, buildErrorEnvelope } from "../skills/formforge/scripts/lib/core/contract.mjs";

function isDirectExecution() {
  if (!process.argv[1]) return false;
  try {
    const entryReal = fs.realpathSync(path.resolve(process.argv[1]));
    const selfReal = fs.realpathSync(fileURLToPath(import.meta.url));
    return entryReal === selfReal;
  } catch {
    return path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
  }
}

if (isDirectExecution()) {
  try {
    const exitCode = await runCli(process.argv.slice(2));
    process.exitCode = exitCode;
  } catch (err) {
    const envelope = buildErrorEnvelope({
      command: "ff",
      code: "INTERNAL_ERROR",
      message: err instanceof Error ? err.message : String(err),
      exitCode: EXIT_CODES.INTERNAL_ERROR,
      details: {
        errorName: err instanceof Error ? err.name : typeof err,
      },
    });
    process.stdout.write(`${JSON.stringify(envelope)}\n`);
    process.exitCode = EXIT_CODES.INTERNAL_ERROR;
  }
}
