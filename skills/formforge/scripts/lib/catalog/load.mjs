import fs from "node:fs";
import path from "node:path";
import { CATALOG_ROOT, resolveInside } from "../core/paths.mjs";
import { readJson, readText } from "../core/io.mjs";
import { badArgs } from "../core/errors.mjs";

export function walkCatalogMetadataDirs(rootDir = CATALOG_ROOT) {
  const dirs = [];
  function walk(cur) {
    if (!fs.existsSync(cur)) return;
    const entries = fs.readdirSync(cur, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    if (entries.some((e) => e.isFile() && e.name === "metadata.json")) {
      dirs.push(cur);
      return;
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (entry.name === "indexes") continue;
      walk(path.join(cur, entry.name));
    }
  }
  walk(rootDir);
  return dirs;
}

export function loadAllCatalogItems(opts = {}) {
  const includeAllStatuses = Boolean(opts.includeAllStatuses);
  const dirs = walkCatalogMetadataDirs(CATALOG_ROOT);
  const items = [];
  for (const dir of dirs) {
    const meta = readJson(path.join(dir, "metadata.json"));
    const relDir = path.relative(CATALOG_ROOT, dir).split(path.sep).join("/");
    const item = {
      ...meta,
      _dir: relDir,
      _absDir: dir,
    };
    if (includeAllStatuses || item.validationStatus === "accepted") {
      items.push(item);
    }
  }
  return items.sort((a, b) => a.id.localeCompare(b.id));
}

export function loadCatalogIndex() {
  const indexPath = path.join(CATALOG_ROOT, "index.json");
  if (!fs.existsSync(indexPath)) {
    return null;
  }
  return readJson(indexPath);
}

export function getCatalogItemById(id) {
  if (!id || typeof id !== "string") {
    throw badArgs("Missing catalog item ID");
  }
  const idx = loadCatalogIndex();
  if (idx?.byId?.[id]) {
    const dir = resolveInside(CATALOG_ROOT, idx.byId[id].dir);
    return {
      ...readJson(path.join(dir, "metadata.json")),
      _dir: idx.byId[id].dir,
      _absDir: dir,
    };
  }
  const all = loadAllCatalogItems({ includeAllStatuses: true });
  const found = all.find((x) => x.id === id);
  if (!found) throw badArgs(`Catalog item not found: ${id}`);
  return found;
}

export function readItemEntry(item, relFile) {
  const base = item._absDir || resolveInside(CATALOG_ROOT, item._dir);
  const abs = resolveInside(base, relFile, { mustExist: true });
  return readText(abs);
}
