import fs from "node:fs";
import path from "node:path";
import { getRouting } from "../core/config.mjs";
import { assertSchema } from "../core/schema.mjs";
import { SKILL_ROOT, resolveInside } from "../core/paths.mjs";
import { validationFailure } from "../core/errors.mjs";

export function loadValidatedRouting() {
  const routing = getRouting();
  assertSchema("routing", routing, "assets/policy/routing.json");

  const aliasToCommand = new Map();
  for (const cmd of routing.commands) {
    for (const alias of cmd.aliases) {
      if (aliasToCommand.has(alias)) {
        throw validationFailure(`Duplicate routing alias '${alias}' in routing.json`);
      }
      aliasToCommand.set(alias, cmd);
    }
    for (const ref of [...cmd.read_refs, ...cmd.optional_refs]) {
      const resolved = resolveInside(SKILL_ROOT, ref);
      if (!fs.existsSync(resolved)) {
        throw validationFailure(`Routing reference missing for command '${cmd.id}': ${ref}`);
      }
    }
  }
  for (const [rmId, rm] of Object.entries(routing.roadmaps)) {
    const resolved = resolveInside(SKILL_ROOT, rm.ref);
    if (!fs.existsSync(resolved)) {
      throw validationFailure(`Roadmap reference missing for '${rmId}': ${rm.ref}`);
    }
  }

  return { routing, aliasToCommand };
}

export function listAllAliases() {
  const { aliasToCommand } = loadValidatedRouting();
  return [...aliasToCommand.keys()].sort();
}
