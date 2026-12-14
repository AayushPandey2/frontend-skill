import fs from "node:fs";
import path from "node:path";
import { CATALOG_ROOT, resolveInside } from "../core/paths.mjs";
import { sha256 } from "../core/hash.mjs";
import { writeJsonAtomic } from "../core/io.mjs";
import { loadAllCatalogItems } from "./load.mjs";

export function computeAdaptedHash(item) {
  const base = item._absDir || resolveInside(CATALOG_ROOT, item._dir);
  const parts = (item.implementationEntries || []).map((rel) => {
    const abs = resolveInside(base, rel);
    return fs.existsSync(abs) ? fs.readFileSync(abs) : Buffer.alloc(0);
  });
  return sha256(Buffer.concat(parts));
}

export function buildCatalogIndexes() {
  const all = loadAllCatalogItems({ includeAllStatuses: true });
  const accepted = all.filter((x) => x.validationStatus === "accepted");

  const compactItems = all.map((x) => ({
    id: x.id,
    version: x.version,
    category: x.category,
    family: x.family,
    semanticRole: x.semanticRole,
    summary: x.summary,
    intentTags: x.intentTags,
    domainTags: x.domainTags,
    density: x.density,
    geometry: x.geometry,
    paletteSupport: x.paletteSupport,
    motionClass: x.motionClass,
    frameworkSupport: x.frameworkSupport,
    requiredStates: x.requiredStates,
    resourceCost: x.resourceCost,
    validationStatus: x.validationStatus,
    dir: x._dir,
    adaptedSha256: x.contentHashes?.adaptedSha256,
  }));

  const byCategory = {};
  const byFamily = {};
  const byStatus = { accepted: 0, experimental: 0, quarantined: 0, retired: 0 };
  const byId = {};

  for (const row of compactItems) {
    byStatus[row.validationStatus] = (byStatus[row.validationStatus] || 0) + 1;
    byId[row.id] = { dir: row.dir, category: row.category, family: row.family, validationStatus: row.validationStatus };
    if (!byCategory[row.category]) byCategory[row.category] = [];
    byCategory[row.category].push(row);
    if (!byFamily[row.family]) byFamily[row.family] = [];
    byFamily[row.family].push(row);
  }

  const indexData = {
    schemaVersion: "5.0.0",
    generatedFrom: "assets/catalog/**/metadata.json",
    totalItems: all.length,
    acceptedItems: accepted.length,
    countsByStatus: byStatus,
    countsByCategory: Object.fromEntries(
      Object.entries(byCategory).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, v.length]),
    ),
    byId,
    items: compactItems,
  };

  writeJsonAtomic(path.join(CATALOG_ROOT, "index.json"), indexData);

  const shardsDir = path.join(CATALOG_ROOT, "indexes");
  fs.mkdirSync(shardsDir, { recursive: true });
  for (const [cat, rows] of Object.entries(byCategory)) {
    writeJsonAtomic(path.join(shardsDir, `${cat}.json`), {
      schemaVersion: "5.0.0",
      category: cat,
      count: rows.length,
      items: rows,
    });
  }

  return indexData;
}
