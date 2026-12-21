#!/usr/bin/env node
/**
 * Formforge v6.0.0-rc.1 canonical CLI dispatcher.
 *
 * - Zero third-party dependencies (Node.js >=18.18.0 built-ins only).
 * - Zero import-time filesystem writes and zero CLI execution on module import.
 * - Default stdout output is always exactly one valid Envelope v1.1.0 JSON object.
 */
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { ArgParseError, parseArgs } from "./lib/core/args.mjs";
import { FormforgeError } from "./lib/core/errors.mjs";
import {
  EXIT_CODES,
  SCHEMA_VERSION,
  buildEnvelope,
  buildErrorEnvelope,
  createTimer,
} from "./lib/core/contract.mjs";
import { validateEnvelope } from "./lib/core/schema.mjs";

export const CLI_VERSION = "6.0.0-rc.1";

const SUBCOMMAND_LISTS = Object.freeze({
  direction: ["compose", "validate", "diverge"],
  tokens: ["generate", "verify"],
  discover: ["list", "get", "search"],
  assets: ["audit"],
  handoff: [
    "init",
    "status",
    "checkpoint",
    "resume",
    "enqueue",
    "resolve",
    "evaluate",
    "budget",
    "stop",
    "done",
    "seal",
    "apply-patch",
    "lock",
    "unlock",
    "protect",
    "rollback",
  ],
});

export const COMMAND_AVAILABILITY = Object.freeze({
  IMPLEMENTED: "IMPLEMENTED",
  LEGACY_COMPATIBLE: "LEGACY_COMPATIBLE",
  UNAVAILABLE_IN_MILESTONE: "UNAVAILABLE_IN_MILESTONE",
  ENVIRONMENT_BLOCKED: "ENVIRONMENT_BLOCKED",
});

/**
 * Exact 9 planned Formforge v6 commands with milestone availability metadata.
 */
export const COMMAND_REGISTRY = Object.freeze({
  doctor: Object.freeze({
    name: "doctor",
    availability: COMMAND_AVAILABILITY.IMPLEMENTED,
    plannedMilestone: "v6.0.0-alpha.2",
    summary: "Run environment, toolchain, and project readiness diagnostics.",
    loader: () => import("./lib/doctor/env-check.mjs").then((m) => m.runDoctorCommand),
  }),
  route: Object.freeze({
    name: "route",
    availability: COMMAND_AVAILABILITY.IMPLEMENTED,
    plannedMilestone: "v6.0.0-alpha.2",
    summary: "Classify workflow mode, surface register, budget, and progressive L2 reads.",
    loader: () => import("./lib/route/classifier.mjs").then((m) => m.runRouteCommand),
  }),
  extract: Object.freeze({
    name: "extract",
    availability: COMMAND_AVAILABILITY.IMPLEMENTED,
    plannedMilestone: "v6.0.0-alpha.2",
    summary: "Statically extract existing project tokens, typography, and component inventory.",
    loader: () => import("./lib/extract/design-doc.mjs").then((m) => m.runExtractCommand),
  }),
  direction: Object.freeze({
    name: "direction",
    availability: COMMAND_AVAILABILITY.IMPLEMENTED,
    plannedMilestone: "v6.0.0-alpha.3",
    summary: "Compose, validate, and evaluate structural divergence for design directions (compose|validate|diverge).",
    subcommands: Object.freeze(["compose", "validate", "diverge"]),
    loader: () => import("./lib/direction/composer.mjs").then((m) => m.runDirectionCommand),
  }),
  tokens: Object.freeze({
    name: "tokens",
    availability: COMMAND_AVAILABILITY.IMPLEMENTED,
    plannedMilestone: "v6.0.0-alpha.3",
    summary: "Generate OKLCH/DTCG/CSS/Tailwind v4 tokens and verify WCAG/APCA contrast (generate|verify).",
    subcommands: Object.freeze(["generate", "verify"]),
    loader: () => import("./lib/tokens/dtcg.mjs").then((m) => m.runTokensCommand),
  }),
  discover: Object.freeze({
    name: "discover",
    availability: COMMAND_AVAILABILITY.IMPLEMENTED,
    plannedMilestone: "v6.0.0-alpha.3",
    summary: "Search local catalog patterns and opt-in approved live sources (list|get|search).",
    subcommands: Object.freeze(["list", "get", "search"]),
    loader: () => import("./lib/discover/live-fetch.mjs").then((m) => m.runDiscoverCommand),
  }),
  assets: Object.freeze({
    name: "assets",
    availability: COMMAND_AVAILABILITY.IMPLEMENTED,
    plannedMilestone: "v6.0.0-alpha.4",
    summary: "Audit visual manifests, binary formats, licenses, budgets, duplicates, and responsive variants (audit).",
    subcommands: Object.freeze(["audit"]),
    loader: () => import("./lib/assets/media-audit.mjs").then((m) => m.runAssetsCommand),
  }),
  verify: Object.freeze({
    name: "verify",
    availability: COMMAND_AVAILABILITY.IMPLEMENTED,
    plannedMilestone: "v6.0.0-alpha.5",
    summary: "Run browser/static verification, live --inspect, --experiment, --contact-sheet, --export-patch, and SARIF 2.1.0.",
    loader: () => import("./lib/verify/backend.mjs").then((m) => m.runVerifyCommand),
  }),
  handoff: Object.freeze({
    name: "handoff",
    availability: COMMAND_AVAILABILITY.IMPLEMENTED,
    plannedMilestone: "v6.0.0-alpha.7",
    summary: "Adaptive two-agent execution controller, convergence/budget tracking, context recovery, and transactional patch persistence.",
    subcommands: Object.freeze([
      "apply-patch",
      "init",
      "status",
      "checkpoint",
      "resume",
      "enqueue",
      "resolve",
      "evaluate",
      "budget",
      "stop",
      "done",
      "seal",
      "lock",
      "unlock",
      "protect",
      "rollback",
    ]),
    loader: () => import("./lib/handoff/recovery.mjs").then((m) => m.runHandoffCommand),
  }),
});

const GLOBAL_OPTIONS_SPEC = Object.freeze({
  help: { type: "boolean", default: false },
  version: { type: "boolean", default: false },
  json: { type: "boolean", default: true },
});

/**
 * Format help payload for human-readable output (--json=false).
 */
function formatHumanHelp() {
  const lines = [
    `Formforge CLI v${CLI_VERSION} (Envelope v${SCHEMA_VERSION})`,
    "",
    "Usage: ff [global-options] <command> [subcommand] [command-options]",
    "",
    "Global Options:",
    "  --help           Show CLI help and command availability",
    "  --version        Show CLI and envelope schema version",
    "  --json[=bool]    Emit Envelope v1.1.0 JSON on stdout (default: true)",
    "",
    "Commands:",
  ];

  for (const entry of Object.values(COMMAND_REGISTRY)) {
    const status =
      entry.availability === COMMAND_AVAILABILITY.IMPLEMENTED
        ? "IMPLEMENTED"
        : `${entry.availability} (planned: ${entry.plannedMilestone})`;
    lines.push(`  ${entry.name.padEnd(11)} ${entry.summary} [${status}]`);
  }
  return `${lines.join("\n")}\n`;
}

/**
 * Format version payload for human-readable output (--json=false).
 */
function formatHumanVersion() {
  return `Formforge CLI v${CLI_VERSION} (Envelope v${SCHEMA_VERSION}, Node ${process.version})\n`;
}

/**
 * Format an error envelope for human-readable output (--json=false).
 */
function formatHumanError(envelope) {
  const err = envelope?.data?.error;
  const code = err?.code || envelope?.data?.code || envelope?.data?.status || "INTERNAL_ERROR";
  const message =
    err?.message ||
    envelope?.data?.reason ||
    (Array.isArray(envelope?.data?.errors) && envelope.data.errors[0]?.message) ||
    "An error occurred";
  const milestone = envelope?.data?.plannedMilestone || err?.details?.plannedMilestone;
  const suffix = milestone && !message.includes(milestone) ? ` (planned for ${milestone})` : "";
  const cmd = envelope?.command;
  const hint =
    code === "BAD_ARGS" && cmd && Object.prototype.hasOwnProperty.call(COMMAND_REGISTRY, cmd)
      ? `\nHint: Run "ff ${cmd} --help --json=false" for usage and examples.`
      : "";
  return `[${code}] ${message}${suffix}${hint}\n`;
}

/**
 * Format an implemented command's successful envelope for human-readable output (--json=false).
 */
function formatHumanCommandResult(commandName, envelope) {
  const data = envelope?.data || {};
  if (commandName === "doctor") {
    const mandatoryOk = data.coreReadiness?.ready ?? data.mandatoryOk ?? envelope.ok;
    const nodeStatus =
      typeof data.runtime?.compatible === "boolean"
        ? data.runtime.compatible ? "COMPATIBLE" : "INCOMPATIBLE"
        : (data.runtime?.status || "UNKNOWN");
    const skillStatus =
      typeof data.runtime?.skillBundle?.intact === "boolean"
        ? data.runtime.skillBundle.intact ? "INTACT" : "BROKEN"
        : (data.skill?.status || "UNKNOWN");
    const lines = [
      `Formforge Doctor (v${CLI_VERSION})`,
      `Mandatory prerequisites: ${mandatoryOk ? "OK" : "BLOCKED"}`,
      `Node.js: ${data.runtime?.nodeVersion || process.version} (${nodeStatus})`,
      `Skill bundle: ${skillStatus}`,
    ];
    if (data.browser && typeof data.browser === "object") {
      const bStatus = data.browser.status || "UNKNOWN";
      const bDetail = data.browser.executablePath
        ? `${bStatus} (${data.browser.executablePath})`
        : bStatus === "NOT_FOUND"
          ? `${bStatus} — set CHROME_PATH or run "npx playwright install chromium"`
          : bStatus;
      lines.push(`Browser: ${bDetail}`);
    }
    const pkgs = data.optionalDependencies?.packages;
    if (pkgs && typeof pkgs === "object") {
      const pw = pkgs["playwright-core"]?.status || pkgs.playwright?.status || "NOT_FOUND";
      const axe = pkgs["axe-core"]?.status || "NOT_FOUND";
      lines.push(`Optional Peers: playwright-core=${pw}, axe-core=${axe}`);
    }
    if (envelope.warnings?.length) {
      lines.push(`Warnings (${envelope.warnings.length}): ${envelope.warnings.join("; ")}`);
    }
    lines.push('Next: ff route --intent "<request>" --project <dir>');
    return `${lines.join("\n")}\n`;
  }

  if (commandName === "route") {
    const primaryIntent = data.primaryIntent || data.intent?.primary || "unknown";
    const scopeId = typeof data.scope === "string" ? data.scope : (data.scope?.id || "unknown");
    const budgetId = typeof data.budgetProfile === "string" ? data.budgetProfile : (data.budgetProfile?.id || "unknown");
    const primaryRegister = data.primaryRegister ?? data.registers?.primary ?? "none";
    const reads = Array.isArray(data.initialReads) ? data.initialReads : (data.contextPlan?.initialReads || []);
    const tokens = data.estimatedInitialTokens ?? data.contextPlan?.estimatedInitialTokens ?? 0;
    const lines = [
      `Formforge Route (v${CLI_VERSION})`,
      `Primary Intent: ${primaryIntent} (scope: ${scopeId}, budget: ${budgetId})`,
      `Primary Register: ${primaryRegister || "none"} | Read-Only: ${Boolean(data.readOnly)}`,
      `Initial Reads (${tokens} est. tokens): ${reads.join(", ") || "none"}`,
    ];
    if (envelope.offloaded && envelope.artifactPath) {
      lines.push(`Artifact: ${envelope.artifactPath}`);
    }
    return `${lines.join("\n")}\n`;
  }

  if (commandName === "extract") {
    const lines = [
      `Formforge Extract (v${CLI_VERSION})`,
      `Project: ${data.project?.root || data.projectRoot || "unknown"}`,
      `Design Doc: ${data.documentPath || data.designDocPath || "none"}`,
      `Artifact: ${data.designInventoryPath || data.artifactPath || envelope.artifactPath || "none"}`,
    ];
    return `${lines.join("\n")}\n`;
  }

  if (commandName === "direction") {
    const sub = data.subcommand || "unknown";
    const lines = [`Formforge Direction:${sub} (v${CLI_VERSION})`];
    if (sub === "compose") {
      lines.push(`Status: ${data.status || "UNKNOWN"} | Scope: ${data.explorationScope || "unknown"} (${data.budgetMode || "standard"})`);
      lines.push(`Selected Concept: ${data.selectedConceptId || "none"} | Divergence: ${data.divergenceStatus || "n/a"}`);
      lines.push(`Output: ${data.outputPath || "none"}`);
    } else if (sub === "validate") {
      lines.push(`Status: ${data.status || "UNKNOWN"} | Errors: ${data.errorCount ?? 0} | Warnings: ${data.warningCount ?? 0}`);
      lines.push(`Surfaces Resolved: ${(data.surfacesResolved || []).join(", ") || "none"}`);
    } else if (sub === "diverge") {
      lines.push(`Status: ${data.status || "UNKNOWN"} | Score: ${data.aggregateScore ?? "n/a"} (threshold: ${data.threshold ?? 0.35})`);
      lines.push(`Candidates: ${data.candidateCount ?? 0} | Scope: ${data.scope || "unknown"} (${data.budgetMode || "standard"})`);
    }
    return `${lines.join("\n")}\n`;
  }

  if (commandName === "tokens") {
    const sub = data.subcommand || "unknown";
    const lines = [`Formforge Tokens:${sub} (v${CLI_VERSION})`];
    if (sub === "generate") {
      const count = Array.isArray(data.writtenFiles) ? data.writtenFiles.length : 0;
      lines.push(`Seed: ${data.seed?.hex || "unknown"} | Theme: ${data.theme || "both"} | Files: ${count}`);
      if (data.wcagSummary) {
        lines.push(`WCAG (${data.wcagSummary.targetLevel}): ${data.wcagSummary.failedCount} failure(s) of ${data.wcagSummary.evaluatedCount} pair(s)`);
      }
    } else if (sub === "verify") {
      const wcagFails = data.wcagNormative?.failedPairs?.length ?? 0;
      const aliasErrs = data.aliasValidation?.errors?.length ?? 0;
      lines.push(`Target Level: ${data.targetLevel || "AA"} | Result: ${data.ok ? "PASS" : "FAIL"} (${wcagFails} WCAG failure(s), ${aliasErrs} alias error(s))`);
    }
    return `${lines.join("\n")}\n`;
  }

  if (commandName === "discover") {
    const sub = data.subcommand || "unknown";
    const lines = [`Formforge Discover:${sub} (v${CLI_VERSION})`];
    if (sub === "list") {
      lines.push(`Matched: ${data.totalMatched ?? 0} / ${data.totalAvailable ?? 0} (returned: ${data.returned ?? 0})`);
    } else if (sub === "get") {
      lines.push(`Item: ${data.item?.id || "unknown"} — ${data.item?.title || "untitled"}`);
    } else if (sub === "search") {
      const count = data.resultCount ?? (Array.isArray(data.results) ? data.results.length : 0);
      const tier = data.tierUsed || data.telemetry?.tierUsed || "tier-1-local";
      const cache = data.cacheStatus || data.telemetry?.cacheStatus || "OFFLINE";
      lines.push(`Query: "${data.query || ""}" | Results: ${count} | Tier: ${tier} | Cache: ${cache}`);
    }
    if (envelope.offloaded && envelope.artifactPath) {
      lines.push(`Artifact: ${envelope.artifactPath}`);
    }
    return `${lines.join("\n")}\n`;
  }

  if (commandName === "assets") {
    const summary = data.summary || {};
    const lines = [
      `Formforge Assets Audit (v${CLI_VERSION}) — ${data.projectId || "unknown"}`,
      `Status: ${summary.status || "UNKNOWN"} | Assets: ${summary.totalAssets ?? 0} | Local Audited: ${summary.auditedLocalFiles ?? 0}`,
      `Mandatory Failures: ${summary.mandatoryFailureCount ?? 0} | Warnings: ${summary.warningCount ?? 0} | Duplicates: ${summary.duplicateGroupCount ?? 0}`,
    ];
    if (envelope.offloaded && envelope.artifactPath) {
      lines.push(`Artifact: ${envelope.artifactPath}`);
    }
    return `${lines.join("\n")}\n`;
  }

  if (commandName === "verify") {
    if (data.mode === "inspect") {
      const lines = [
        `Formforge Verify:inspect (v${CLI_VERSION}) — Tier: ${data.verificationTier || "unknown"}`,
        `Inspection: ${data.inspectionId || "unknown"} | Route: ${data.route || "/"} | Issues: ${data.diagnosticIssues?.length ?? data.diagnosticIssueCount ?? 0}`,
      ];
      if (data.artifactPath) lines.push(`Artifact: ${data.artifactPath}`);
      return `${lines.join("\n")}\n`;
    }
    if (data.mode === "experiment") {
      const lines = [
        `Formforge Verify:experiment (v${CLI_VERSION}) — Tier: ${data.verificationTier || "unknown"}`,
        `Experiment: ${data.experimentId || "unknown"} | Revert Clean: ${Boolean(data.revertAllClean)} | Status: ${data.sessionStatus || "UNKNOWN"}`,
      ];
      if (data.contactSheetPath) lines.push(`Contact Sheet: ${data.contactSheetPath}`);
      if (data.experimentArtifactPath) lines.push(`Artifact: ${data.experimentArtifactPath}`);
      if (data.patchProposalPath) lines.push(`Patch Proposal (${data.patchability}): ${data.patchProposalPath}`);
      return `${lines.join("\n")}\n`;
    }
    if (data.mode === "contact-sheet") {
      const lines = [
        `Formforge Verify:contact-sheet (v${CLI_VERSION}) — Tier: ${data.verificationTier || "unknown"}`,
        `Contact Sheet: ${data.contactSheetPath || "none"} | Rows: ${data.rowCount ?? 0} | Cells: ${data.cellCount ?? 0}`,
      ];
      return `${lines.join("\n")}\n`;
    }
    const cov = data.coverage || {};
    const counts = data.issueCounts || {
      total: Array.isArray(data.issues) ? data.issues.length : 0,
      confirmed: Array.isArray(data.issues) ? data.issues.filter((i) => i.status === "CONFIRMED").length : 0,
    };
    const lines = [
      `Formforge Verify (v${CLI_VERSION}) — Tier: ${data.verificationTier || "unknown"}`,
      `Result: ${envelope.ok ? "PASS" : "FAIL"} | Issues: ${counts.total ?? 0} (${counts.confirmed ?? 0} confirmed) | Routes Tested: ${cov.routesTestedCount ?? (data.routesTested?.length || 0)}`,
    ];
    const shotCount =
      typeof data.screenshotCount === "number"
        ? data.screenshotCount
        : Array.isArray(data.screenshots)
          ? data.screenshots.length
          : null;
    if (shotCount !== null) {
      lines.push(`Screenshots: ${shotCount}`);
    }
    if (Array.isArray(data.limitations) && data.limitations.length > 0) {
      lines.push(`Limitations / Unverified (${data.limitations.length}): ${data.limitations.slice(0, 3).join(" | ")}`);
    }
    if (data.sarifPath) {
      lines.push(`SARIF: ${data.sarifPath}`);
    }
    if (envelope.offloaded && envelope.artifactPath) {
      lines.push(`Artifact: ${envelope.artifactPath}`);
    }
    return `${lines.join("\n")}\n`;
  }

  if (commandName === "handoff") {
    const sub = data.subcommand || "unknown";
    if (sub === "apply-patch") {
      const lines = [
        `Formforge Handoff:${sub} (v${CLI_VERSION})`,
        `Status: ${data.status || (envelope.ok ? "COMMITTED" : "FAILED")} | Transaction: ${data.transactionId || "none"} | Mutated: ${Boolean(data.mutated)}`,
      ];
      if (data.checkpointDir) lines.push(`Checkpoint: ${data.checkpointDir}`);
      return `${lines.join("\n")}\n`;
    }
    const lines = [`Formforge Handoff:${sub} (v${CLI_VERSION})`];
    if (data.taskId) lines.push(`Task: ${data.taskId} | State: ${data.state || "unknown"} | Mode: ${data.executionMode || "unknown"}`);
    if (data.decision) lines.push(`Decision: ${data.decision} -> ${data.recommendedNextState || data.state || "unknown"}`);
    if (data.status && !data.decision) lines.push(`Status: ${data.status}${data.code ? ` (${data.code})` : ""}`);
    if (["status", "done", "seal", "resume"].includes(sub)) {
      const openCount = data.issueSummary?.openCount ?? data.openIssues?.length ?? (Array.isArray(data.issues) ? data.issues.filter((i) => i.status !== "VERIFIED_RESOLVED").length : null);
      const resolvedCount = data.issueSummary?.resolvedCount ?? data.resolvedIssues?.length ?? (Array.isArray(data.issues) ? data.issues.filter((i) => i.status === "VERIFIED_RESOLVED").length : null);
      if (openCount !== null || resolvedCount !== null) {
        lines.push(`Issues: ${openCount ?? 0} open, ${resolvedCount ?? 0} resolved`);
      }
      if (Array.isArray(data.scopedFiles) && data.scopedFiles.length > 0) {
        const preview = data.scopedFiles.slice(0, 5).join(", ");
        const extra = data.scopedFiles.length > 5 ? ` (+${data.scopedFiles.length - 5} more)` : "";
        lines.push(`Scoped Files (${data.scopedFiles.length}): ${preview}${extra}`);
      }
      const unavail = [];
      const measured = data.budget?.measured || data.resourceReport?.measuredConsumption;
      if (measured && typeof measured === "object") {
        for (const [k, v] of Object.entries(measured)) {
          if (v === "UNAVAILABLE" || v === null) unavail.push(k);
        }
      }
      if (unavail.length > 0) {
        lines.push(`Unavailable Metrics: ${unavail.join(", ")}`);
      }
      if (data.nextAction || data.recommendedNextAction) {
        lines.push(`Next Action: ${data.nextAction || data.recommendedNextAction}`);
      }
    }
    if (data.checkpointId) lines.push(`Checkpoint: ${data.checkpointId}`);
    if (data.sealPath) lines.push(`Seal: ${data.sealPath}`);
    if (data.stopReason) lines.push(`Stop Reason: ${data.stopReason}`);
    return `${lines.join("\n")}\n`;
  }

  return `${JSON.stringify(data, null, 2)}\n`;
}

/**
 * Emit an envelope to stdout (JSON mode) or human-readable output to stdout/stderr.
 * Guarantees exactly one valid Envelope v1.1.0 JSON object on stdout in JSON mode.
 */
function emitOutput(envelope, { jsonMode, stdout, stderr, humanText }) {
  if (jsonMode) {
    const check = validateEnvelope(envelope);
    const safeEnvelope = check.valid
      ? envelope
      : buildErrorEnvelope({
          command: typeof envelope?.command === "string" && envelope.command ? envelope.command : "ff",
          code: "INTERNAL_ERROR",
          message: "Internal envelope validation failed",
          exitCode: EXIT_CODES.INTERNAL_ERROR,
          durationMs: typeof envelope?.durationMs === "number" && envelope.durationMs >= 0 ? envelope.durationMs : 0,
          details: { validationErrors: check.errors },
        });
    stdout.write(`${JSON.stringify(safeEnvelope)}\n`);
    return safeEnvelope.exitCode;
  }

  if (envelope.ok) {
    stdout.write(humanText ?? `${JSON.stringify(envelope.data, null, 2)}\n`);
  } else {
    stderr.write(humanText ?? formatHumanError(envelope));
  }
  return envelope.exitCode;
}

/**
 * Inspect tokens for explicit `--json=false` / `--json=true` / `--json` preference
 * without throwing, used only to select output mode when formatting parse errors.
 */
function detectJsonMode(argv) {
  let jsonMode = true;
  if (!Array.isArray(argv)) return jsonMode;
  for (const token of argv) {
    if (token === "--") break;
    if (token === "--json" || token === "--json=true") {
      jsonMode = true;
    } else if (token === "--json=false") {
      jsonMode = false;
    }
  }
  return jsonMode;
}

/**
 * Split argv into leading global tokens (before the first positional command),
 * the command name (if any), and trailing command arguments.
 */
function splitGlobalAndCommand(argv) {
  const leading = [];
  let commandIndex = -1;

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--") {
      if (i + 1 < argv.length) {
        commandIndex = i + 1;
      }
      break;
    }
    if (token.startsWith("-")) {
      leading.push(token);
      continue;
    }
    commandIndex = i;
    break;
  }

  if (commandIndex === -1) {
    return { leading, command: null, commandArgv: [] };
  }

  return {
    leading,
    command: argv[commandIndex],
    commandArgv: argv.slice(commandIndex + 1),
  };
}

/**
 * Execute the Formforge CLI with the given argv and optional I/O streams.
 *
 * @param {string[]} [argv]
 * @param {{ stdout?: { write: (s: string) => unknown }, stderr?: { write: (s: string) => unknown } }} [ioStreams]
 * @returns {Promise<number>} Exit code (0..4)
 */
export async function runCli(argv = [], ioStreams = {}) {
  const timer = createTimer();
  const stdout = ioStreams?.stdout ?? process.stdout;
  const stderr = ioStreams?.stderr ?? process.stderr;
  let jsonMode = detectJsonMode(argv);

  try {
    if (!Array.isArray(argv) || !argv.every((arg) => typeof arg === "string")) {
      throw new ArgParseError("CLI argv must be an array of strings", {
        flag: null,
        expected: "string[]",
        received: typeof argv,
      });
    }

    const { leading, command, commandArgv } = splitGlobalAndCommand(argv);

    // Strictly validate leading global flags
    const parsedGlobal = parseArgs(leading, {
      options: GLOBAL_OPTIONS_SPEC,
      positionals: { min: 0, max: 0 },
    });
    jsonMode = Boolean(parsedGlobal.options.json);

    // Also allow trailing --json / --json=false / --help when attached to a command
    let trailingHelp = false;
    for (const token of commandArgv) {
      if (token === "--") break;
      if (token === "--json") {
        jsonMode = true;
      } else if (token === "--json=true") {
        jsonMode = true;
      } else if (token === "--json=false") {
        jsonMode = false;
      } else if (token.startsWith("--json=")) {
        // Trigger strict boolean validation error via parseArgs
        parseArgs([token], { options: { json: { type: "boolean" } } });
      } else if (token === "--help") {
        trailingHelp = true;
      }
    }

    // Top-level --version
    if (parsedGlobal.options.version) {
      const envelope = await buildEnvelope({
        command: "version",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        data: {
          version: CLI_VERSION,
          schemaVersion: SCHEMA_VERSION,
          milestone: `v${CLI_VERSION}`,
          nodeVersion: process.version,
        },
      });
      return emitOutput(envelope, {
        jsonMode,
        stdout,
        stderr,
        humanText: formatHumanVersion(),
      });
    }

    // Top-level --help or bare invocation (no command)
    if (parsedGlobal.options.help || command === null) {
      const commands = Object.values(COMMAND_REGISTRY).map((entry) => ({
        name: entry.name,
        availability: entry.availability,
        plannedMilestone: entry.plannedMilestone,
        summary: entry.summary,
        ...(entry.subcommands ? { subcommands: [...entry.subcommands] } : {}),
      }));
      const envelope = await buildEnvelope({
        command: "help",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        data: {
          version: CLI_VERSION,
          schemaVersion: SCHEMA_VERSION,
          usage: "ff [global-options] <command> [subcommand] [command-options]",
          globalOptions: ["--help", "--version", "--json"],
          commands,
        },
      });
      return emitOutput(envelope, {
        jsonMode,
        stdout,
        stderr,
        humanText: formatHumanHelp(),
      });
    }

    // Unknown command
    if (!Object.prototype.hasOwnProperty.call(COMMAND_REGISTRY, command)) {
      const envelope = buildErrorEnvelope({
        command,
        code: "BAD_ARGS",
        message: `Unknown command "${command}". Run "ff --help" to list planned commands.`,
        exitCode: EXIT_CODES.BAD_ARGS,
        durationMs: timer.elapsedMs(),
        details: {
          requestedCommand: command,
          knownCommands: Object.keys(COMMAND_REGISTRY),
        },
      });
      return emitOutput(envelope, { jsonMode, stdout, stderr });
    }

    const entry = COMMAND_REGISTRY[command];

    // Command unavailable in current alpha.4 milestone
    if (entry.availability === COMMAND_AVAILABILITY.UNAVAILABLE_IN_MILESTONE) {
      const envelope = buildErrorEnvelope({
        command: entry.name,
        code: "NOT_IMPLEMENTED_IN_MILESTONE",
        message: `Command "${entry.name}" is not implemented in Formforge v${CLI_VERSION} (planned for ${entry.plannedMilestone}).`,
        exitCode: EXIT_CODES.BLOCKED,
        durationMs: timer.elapsedMs(),
        details: {
          command: entry.name,
          availability: entry.availability,
          plannedMilestone: entry.plannedMilestone,
          helpRequested: trailingHelp,
        },
      });
      envelope.data.availability = entry.availability;
      envelope.data.plannedMilestone = entry.plannedMilestone;
      return emitOutput(envelope, { jsonMode, stdout, stderr });
    }

    // Environment-blocked command
    if (entry.availability === COMMAND_AVAILABILITY.ENVIRONMENT_BLOCKED) {
      const envelope = buildErrorEnvelope({
        command: entry.name,
        code: "ENVIRONMENT_BLOCKED",
        message: `Command "${entry.name}" is blocked by the current runtime environment.`,
        exitCode: EXIT_CODES.BLOCKED,
        durationMs: timer.elapsedMs(),
        details: {
          command: entry.name,
          availability: entry.availability,
          plannedMilestone: entry.plannedMilestone,
        },
      });
      envelope.data.availability = entry.availability;
      envelope.data.plannedMilestone = entry.plannedMilestone;
      return emitOutput(envelope, { jsonMode, stdout, stderr });
    }

    // Per-command --help for implemented commands
    if (trailingHelp) {
      const usageMap = {
        doctor: {
          usage: "ff doctor [--project <dir>] [--check-loopback] [--json]",
          options: ["--project <dir>", "--check-loopback", "--json"],
          examples: [
            "ff doctor --project . --json=false",
            "ff doctor --check-loopback --json",
          ],
        },
        route: {
          usage: "ff route --intent \"<request>\" [--project <dir>] [--json]",
          options: ["--intent <text>", "--project <dir>", "--json"],
          examples: [
            'ff route --intent "Build a SaaS landing page" --project . --json=false',
            'ff route --intent "Fix button padding" --project .',
          ],
        },
        extract: {
          usage: "ff extract --project <dir> [--out <path>] [--overwrite] [--json]",
          options: ["--project <dir>", "--out <path>", "--overwrite", "--json"],
          examples: [
            "ff extract --project . --json=false",
            "ff extract --project ./app --overwrite",
          ],
        },
        direction: {
          usage: "ff direction <compose|validate|diverge> --input <file> [--project <dir>] [--scope <scope>] [--budget <standard|tight>] [--out <file>] [--json]",
          subcommands: SUBCOMMAND_LISTS.direction,
          options: ["--input <file>", "--project <dir>", "--scope <scope>", "--budget <standard|tight>", "--out <file>", "--json"],
          examples: [
            "ff direction validate --input .formforge/design-direction.json --project .",
            "ff direction compose --input brief.json --scope greenfield --project .",
          ],
        },
        tokens: {
          usage: "ff tokens <generate|verify> [--seed <hex> | --input <file>] [--project <dir>] [--format <css|dtcg|tailwind-v4|all>] [--theme <both|light|dark>] [--preserve-brand] [--target-level <AA|AAA>] [--json]",
          subcommands: SUBCOMMAND_LISTS.tokens,
          options: ["--seed <hex>", "--input <file>", "--project <dir>", "--format <css|dtcg|tailwind-v4|all>", "--theme <both|light|dark>", "--preserve-brand", "--name <prefix>", "--out <dir>", "--direction <file>", "--target-level <AA|AAA>", "--json"],
          examples: [
            'ff tokens generate --seed "#2563eb" --project . --format all --json=false',
            "ff tokens verify --input .formforge/generated-tokens/tokens.dtcg.json --target-level AA",
          ],
        },
        discover: {
          usage: "ff discover <list|get|search> [--query \"<query>\" | --id <id>] [--project <dir>] [--live] [--mode <register>] [--purpose <purpose>] [--framework <fw>] [--cache-ttl <days>] [--limit <n>] [--json]",
          subcommands: SUBCOMMAND_LISTS.discover,
          options: ["--query <text>", "--id <id>", "--project <dir>", "--live", "--category <cat>", "--mode <register>", "--purpose <purpose>", "--framework <fw>", "--cache-ttl <days>", "--limit <n>", "--json"],
          examples: [
            'ff discover search --query "pricing" --project . --json=false',
            "ff discover list --category hero --limit 5",
          ],
        },
        assets: {
          usage: "ff assets <audit> --manifest <path> [--project <dir>] [--json]",
          subcommands: SUBCOMMAND_LISTS.assets,
          options: ["--manifest <path>", "--project <dir>", "--json"],
          examples: [
            "ff assets audit --manifest visual-manifest.json --project . --json=false",
          ],
        },
        verify: {
          usage: "ff verify [--url <url> | --dir <dir> | --static-only] [--inspect [--target <sel>] [--overlays]] [--experiment <file> [--selection <file>] [--export-patch <id>]] [--contact-sheet] [--project <dir>] [--direction <file>] [--manifest <file>] [--routes <list>] [--max-routes <n>] [--settle-timeout-ms <ms>] [--full-matrix] [--sarif] [--cdp-url <ws>] [--json]",
          options: ["--url <url>", "--dir <dir>", "--project <dir>", "--inspect", "--target <selector>", "--overlays", "--experiment <file>", "--contact-sheet", "--export-patch <variantId>", "--selection <file>", "--direction <file>", "--manifest <file>", "--routes <list>", "--max-routes <n>", "--settle-timeout-ms <ms>", "--full-matrix", "--static-only", "--sarif", "--cdp-url <ws>", "--backend <auto|playwright|cdp>", "--screenshots", "--json"],
          examples: [
            "ff verify --static-only --project . --json=false",
            "ff verify --url http://127.0.0.1:4173 --project . --full-matrix --sarif",
          ],
        },
        handoff: {
          usage: "ff handoff <init|status|checkpoint|resume|enqueue|resolve|evaluate|budget|stop|done|seal|apply-patch|lock|unlock|protect|rollback> [options] [--project <dir>] [--json]",
          subcommands: SUBCOMMAND_LISTS.handoff,
          options: [
            "--project <dir>",
            "--task-id <id>",
            "--issue-id <id>",
            "--intent <text>",
            "--scope <scope>",
            "--budget <profile>",
            "--input <file>",
            "--actor <builder|critic>",
            "--execution-mode <mode>",
            "--checkpoint <id>",
            "--acknowledge-drift",
            "--record <file>",
            "--reallocate <file>",
            "--url <url>",
            "--dir <dir>",
            "--json",
          ],
          examples: [
            'ff handoff init --intent "Redesign hero" --project . --json=false',
            "ff handoff status --project . --json=false",
          ],
        },
      };
      const meta = usageMap[entry.name] || { usage: `ff ${entry.name} [options]`, options: ["--json"], examples: [] };
      const helpEnv = await buildEnvelope({
        command: entry.name,
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        data: {
          command: entry.name,
          availability: entry.availability,
          summary: entry.summary,
          usage: meta.usage,
          ...(meta.subcommands ? { subcommands: meta.subcommands } : {}),
          options: meta.options,
          examples: meta.examples,
          version: CLI_VERSION,
        },
      });
      const examplesBlock =
        meta.examples.length > 0 ? `\nExamples:\n${meta.examples.map((ex) => `  ${ex}`).join("\n")}\n` : "";
      return emitOutput(helpEnv, {
        jsonMode,
        stdout,
        stderr,
        humanText: `${meta.usage}\n${entry.summary}\nOptions: ${meta.options.join(", ")}\n${examplesBlock}`,
      });
    }

    // Implemented command lazy loader dispatch
    if (typeof entry.loader !== "function") {
      throw new Error(`Command "${entry.name}" is marked ${entry.availability} but has no loader`);
    }

    // Strip leading global --json flags for subcommand-based commands so
    // `ff tokens --json=false` reports "Missing tokens subcommand" cleanly.
    let dispatchArgv = commandArgv;
    if (Object.prototype.hasOwnProperty.call(SUBCOMMAND_LISTS, entry.name)) {
      const stripped = [];
      let seenNonJson = false;
      for (const token of commandArgv) {
        if (!seenNonJson && (token === "--json" || token === "--json=true" || token === "--json=false")) {
          continue;
        }
        seenNonJson = true;
        stripped.push(token);
      }
      dispatchArgv = stripped;
      if (dispatchArgv.length === 0) {
        const expected = SUBCOMMAND_LISTS[entry.name];
        const missingEnv = buildErrorEnvelope({
          command: entry.name,
          code: "BAD_ARGS",
          message: `Missing ${entry.name} subcommand. Expected one of: ${expected.join(", ")}. Run "ff ${entry.name} --help" for examples.`,
          exitCode: EXIT_CODES.BAD_ARGS,
          durationMs: timer.elapsedMs(),
          details: { command: entry.name, expectedSubcommands: expected },
        });
        return emitOutput(missingEnv, { jsonMode, stdout, stderr });
      }
    }

    const handler = await entry.loader();
    const result = await handler(dispatchArgv, { stdout, stderr, jsonMode });
    const envelope =
      result && typeof result === "object" && result.envelope
        ? result.envelope
        : await buildEnvelope({
            command: entry.name,
            ok: result.exitCode === EXIT_CODES.OK,
            exitCode: result.exitCode,
            durationMs: timer.elapsedMs(),
            data: result.data ?? {},
            warnings: result.warnings ?? [],
            projectDir: result.projectDir ?? null,
          });
    return emitOutput(envelope, {
      jsonMode,
      stdout,
      stderr,
      humanText: result?.humanText ?? (envelope.ok ? formatHumanCommandResult(entry.name, envelope) : undefined),
    });
  } catch (err) {
    if (err instanceof ArgParseError) {
      const envelope = buildErrorEnvelope({
        command: "ff",
        code: err.code,
        message: err.message,
        exitCode: EXIT_CODES.BAD_ARGS,
        durationMs: timer.elapsedMs(),
        details: err.details,
      });
      return emitOutput(envelope, { jsonMode, stdout, stderr });
    }

    if (err instanceof FormforgeError) {
      const codeNum = Number.isInteger(err.exitCode) ? err.exitCode : EXIT_CODES.INTERNAL_ERROR;
      const envelope = buildErrorEnvelope({
        command: "ff",
        code: err.code || "INTERNAL_ERROR",
        message: err.message,
        exitCode: codeNum,
        durationMs: timer.elapsedMs(),
        details: err.details || {},
      });
      return emitOutput(envelope, { jsonMode, stdout, stderr });
    }

    const message = err instanceof Error ? err.message : String(err);
    const envelope = buildErrorEnvelope({
      command: "ff",
      code: "INTERNAL_ERROR",
      message,
      exitCode: EXIT_CODES.INTERNAL_ERROR,
      durationMs: timer.elapsedMs(),
      details: {
        errorName: err instanceof Error ? err.name : typeof err,
      },
    });
    return emitOutput(envelope, { jsonMode, stdout, stderr });
  }
}

/**
 * Determine whether this module is being executed directly as the main script.
 * Resolves symlinks via fs.realpathSync and safely handles missing process.argv[1].
 */
function isDirectExecution() {
  if (!process.argv[1]) return false;
  try {
    const entryRealPath = fs.realpathSync(process.argv[1]);
    const moduleRealPath = fs.realpathSync(fileURLToPath(import.meta.url));
    return entryRealPath === moduleRealPath;
  } catch {
    return false;
  }
}

if (isDirectExecution()) {
  runCli(process.argv.slice(2))
    .then((exitCode) => {
      process.exitCode = exitCode;
    })
    .catch((err) => {
      const envelope = buildErrorEnvelope({
        command: "ff",
        code: "INTERNAL_ERROR",
        message: err instanceof Error ? err.message : String(err),
        exitCode: EXIT_CODES.INTERNAL_ERROR,
      });
      process.stdout.write(`${JSON.stringify(envelope)}\n`);
      process.exitCode = EXIT_CODES.INTERNAL_ERROR;
    });
}
