import { validationFailure } from "../core/errors.mjs";
import { loadAllCatalogItems } from "./load.mjs";

export function detectDependencyCycles(items = loadAllCatalogItems({ includeAllStatuses: true })) {
  const byId = new Map(items.map((x) => [x.id, x]));
  const visiting = new Set();
  const visited = new Set();
  const cycles = [];
  const missing = [];

  function dfs(id, stack) {
    if (visited.has(id)) return;
    if (visiting.has(id)) {
      const idx = stack.indexOf(id);
      cycles.push(stack.slice(idx).concat(id));
      return;
    }
    visiting.add(id);
    const node = byId.get(id);
    for (const dep of node?.dependencies || []) {
      if (!byId.has(dep)) {
        missing.push({ item: id, missingDep: dep });
      } else {
        dfs(dep, [...stack, id]);
      }
    }
    visiting.delete(id);
    visited.add(id);
  }

  for (const item of items) {
    dfs(item.id, []);
  }
  return { cycles, missing };
}

export function resolveDependencyClosure(seedIds, items = loadAllCatalogItems({ includeAllStatuses: true })) {
  const byId = new Map(items.map((x) => [x.id, x]));
  const ordered = [];
  const seen = new Set();
  const visiting = new Set();

  function visit(id) {
    if (seen.has(id)) return;
    if (visiting.has(id)) {
      throw validationFailure(`Cyclic catalog dependency involving '${id}'`);
    }
    const item = byId.get(id);
    if (!item) {
      throw validationFailure(`Missing catalog dependency '${id}'`);
    }
    visiting.add(id);
    for (const dep of item.dependencies || []) {
      visit(dep);
    }
    visiting.delete(id);
    seen.add(id);
    ordered.push(item);
  }

  for (const id of seedIds) visit(id);
  return ordered;
}
