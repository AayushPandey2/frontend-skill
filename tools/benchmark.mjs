#!/usr/bin/env node
/**
 * Formforge v6.0.0-rc.1 benchmark CLI entrypoint (`npm run benchmark -- <subcommand>`).
 * Replaces the obsolete v5 runner that depended on deleted lib/audit/* and assets/kit/*.
 */
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { runBenchmarkCommand } from "../benchmarks/lib/cli.mjs";

function isDirectExecution() {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

export { runBenchmarkCommand };

if (isDirectExecution()) {
  const exitCode = await runBenchmarkCommand(process.argv.slice(2));
  process.exitCode = exitCode;
}
