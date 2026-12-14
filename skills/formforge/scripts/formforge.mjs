#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { SKILL_ROOT, projectWorkspaceDir, runDir } from "./lib/core/paths.mjs";
import { EXIT_CODES, FormforgeError, badArgs, blockedError } from "./lib/core/errors.mjs";
import { getThresholds, getCapabilities, getPolicyBundleDigest } from "./lib/core/config.mjs";
import { readJson } from "./lib/core/io.mjs";
import { formatOutput, logError } from "./lib/core/logging.mjs";
import { resolveRoute } from "./lib/routing/resolve.mjs";
import { getRuntimeCapabilities } from "./lib/providers/capabilities.mjs";
import { loadAllCatalogItems, getCatalogItemById } from "./lib/catalog/load.mjs";
import { buildCatalogIndexes } from "./lib/catalog/index.mjs";
import { validateCatalog } from "./lib/catalog/validate.mjs";
import { exportCatalogSelection } from "./lib/catalog/export.mjs";
import { generateCatalogPreviewHtml } from "./lib/catalog/preview.mjs";

const require = createRequire(import.meta.url);

function parseCliArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith("--")) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i += 1;
      }
    } else {
      positionals.push(token);
    }
  }
  return { positionals, flags };
}

function checkChromiumAvailable() {
  try {
    const pw = require("playwright");
    const exe = pw.chromium.executablePath();
    return { available: Boolean(exe && fs.existsSync(exe)), executablePath: exe || null };
  } catch (err) {
    return { available: false, executablePath: null, error: err.message };
  }
}

async function cmdDoctor(flags) {
  const thresholds = getThresholds();
  const caps = getCapabilities();
  const runtimeCaps = getRuntimeCapabilities();
  const chromium = checkChromiumAvailable();
  const pkg = readJson(path.join(SKILL_ROOT, "package.json"));

  let axeResolved = null;
  try {
    axeResolved = require.resolve("axe-core/axe.min.js");
  } catch {
    axeResolved = null;
  }

  let catalogItems = 0;
  const indexFile = path.join(SKILL_ROOT, "assets", "catalog", "index.json");
  if (fs.existsSync(indexFile)) {
    const idx = readJson(indexFile);
    catalogItems = idx.totalItems || (idx.items ? idx.items.length : 0);
  }

  return {
    ok: true,
    skillVersion: pkg.version,
    skillRoot: SKILL_ROOT,
    nodeVersion: process.version,
    nodeRequired: `>=${caps.nodeMinimumVersion}`,
    platform: process.platform,
    arch: process.arch,
    policyDigest: getPolicyBundleDigest(),
    viewports: thresholds.viewports,
    chromium,
    axeCore: Boolean(axeResolved),
    catalogItems,
    provider: runtimeCaps,
    project: flags.project ? path.resolve(flags.project) : null,
  };
}

async function cmdRoute(flags) {
  if (!flags.intent || typeof flags.intent !== "string") {
    throw badArgs("Missing required --intent TEXT argument");
  }
  return resolveRoute(flags.intent, { project: flags.project, mode: flags.mode });
}

async function cmdStatus(flags) {
  if (!flags.project || typeof flags.project !== "string") {
    throw badArgs("Missing required --project PATH argument");
  }
  const ws = projectWorkspaceDir(flags.project);
  const statePath = path.join(ws, "state.json");
  if (!fs.existsSync(statePath)) {
    return {
      ok: true,
      project: path.resolve(flags.project),
      initialized: false,
      state: "NEW",
      activeRun: null,
    };
  }
  const state = readJson(statePath);
  return {
    ok: true,
    project: path.resolve(flags.project),
    initialized: true,
    ...state,
  };
}

function unimplemented(cmdName, milestone) {
  throw blockedError(
    `Subcommand '${cmdName}' requires ${milestone} module integration (not yet wired).`,
    { command: cmdName, targetMilestone: milestone },
  );
}

async function dispatch(argv) {
  const { positionals, flags } = parseCliArgs(argv);
  const cmd = positionals[0];
  const sub = positionals[1];
  const asJson = Boolean(flags.json);

  if (!cmd || cmd === "--help" || cmd === "-h" || cmd === "help") {
    return {
      asJson,
      code: EXIT_CODES.OK,
      data: {
        name: "formforge",
        version: "5.0.0",
        commands: [
          "doctor", "route", "init", "plan", "select", "prototype",
          "compile", "audit", "review request|ingest", "gate", "status",
          "catalog list|get|index|validate|test|export",
          "research plan|ingest", "experiment compare|ablate", "export tokens",
        ],
      },
    };
  }

  let data;
  switch (cmd) {
    case "doctor":
      data = await cmdDoctor(flags);
      break;
    case "route":
      data = await cmdRoute(flags);
      break;
    case "status":
      data = await cmdStatus(flags);
      break;
    case "catalog": {
      if (!["list", "get", "index", "validate", "test", "export", "preview"].includes(sub)) {
        throw badArgs(`Unknown catalog subcommand '${sub || ""}'. Expected: list|get|index|validate|test|export|preview`);
      }
      if (sub === "list") {
        let items = loadAllCatalogItems({ includeAllStatuses: Boolean(flags.all) });
        if (flags.category) items = items.filter((x) => x.category === flags.category);
        if (flags.family) items = items.filter((x) => x.family === flags.family);
        data = {
          ok: true,
          count: items.length,
          items: items.map((x) => ({
            id: x.id,
            category: x.category,
            family: x.family,
            motionClass: x.motionClass,
            validationStatus: x.validationStatus,
            summary: x.summary,
          })),
        };
      } else if (sub === "get") {
        const item = getCatalogItemById(flags.id);
        data = { ok: true, item };
      } else if (sub === "index") {
        const idx = buildCatalogIndexes();
        data = { ok: true, totalItems: idx.totalItems, acceptedItems: idx.acceptedItems, countsByCategory: idx.countsByCategory };
      } else if (sub === "validate") {
        const res = validateCatalog({ id: flags.id });
        if (!res.valid) {
          return { asJson, code: EXIT_CODES.RULE_FAILURE, data: { ok: false, ...res } };
        }
        data = { ok: true, ...res };
      } else if (sub === "export") {
        if (!flags.ids || !flags.out) {
          throw badArgs("catalog export requires --ids ID,ID and --out PATH");
        }
        const ids = String(flags.ids).split(",").map((s) => s.trim()).filter(Boolean);
        data = { ok: true, ...exportCatalogSelection(ids, flags.out) };
      } else if (sub === "preview") {
        data = { ok: true, ...generateCatalogPreviewHtml() };
      } else if (sub === "test") {
        const val = validateCatalog({ id: flags.id });
        if (!val.valid) {
          return { asJson, code: EXIT_CODES.RULE_FAILURE, data: { ok: false, ...val } };
        }
        data = { ok: true, checked: val.checked, validation: "PASS" };
      }
      break;
    }
    case "init":
    case "plan":
    case "select":
      unimplemented(cmd, "M04");
      break;
    case "export":
      if (sub !== "tokens") throw badArgs(`Unknown export target '${sub || ""}'. Expected: tokens`);
      unimplemented("export tokens", "M04");
      break;
    case "compile":
      unimplemented("compile", "M05");
      break;
    case "research":
      if (!["plan", "ingest"].includes(sub)) throw badArgs(`Unknown research subcommand '${sub || ""}'`);
      unimplemented(`research ${sub}`, "M07");
      break;
    case "audit":
      unimplemented("audit", "M08");
      break;
    case "review":
      if (!["request", "ingest"].includes(sub)) throw badArgs(`Unknown review subcommand '${sub || ""}'`);
      unimplemented(`review ${sub}`, "M09");
      break;
    case "gate":
      unimplemented("gate", "M09");
      break;
    case "prototype":
      unimplemented("prototype", "M10");
      break;
    case "experiment":
      if (!["compare", "ablate"].includes(sub)) throw badArgs(`Unknown experiment subcommand '${sub || ""}'`);
      unimplemented(`experiment ${sub}`, "M10");
      break;
    default:
      throw badArgs(`Unknown formforge command '${cmd}'. Run 'formforge help'.`);
  }

  return { asJson, code: EXIT_CODES.OK, data };
}

export async function runCli(argv = process.argv.slice(2)) {
  const asJson = argv.includes("--json");
  try {
    const res = await dispatch(argv);
    console.log(formatOutput(res.data, res.asJson));
    return res.code;
  } catch (err) {
    if (err instanceof FormforgeError) {
      logError(err, asJson);
      return err.exitCode;
    }
    logError(err, asJson);
    return EXIT_CODES.INTERNAL;
  }
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("formforge.mjs")) {
  const code = await runCli(process.argv.slice(2));
  process.exit(code);
}
