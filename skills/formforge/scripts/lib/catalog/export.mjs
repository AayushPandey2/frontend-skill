import fs from "node:fs";
import path from "node:path";
import { CATALOG_ROOT, resolveInside } from "../core/paths.mjs";
import { writeJsonAtomic } from "../core/io.mjs";
import { resolveDependencyClosure } from "./graph.mjs";

/**
 * Selectively export only the requested catalog item IDs and their transitive dependencies.
 * Never exports demos or the entire catalog bundle.
 */
export function exportCatalogSelection(ids, outDir) {
  const closure = resolveDependencyClosure(ids);
  const absOut = path.resolve(outDir);
  fs.mkdirSync(absOut, { recursive: true });

  const exported = [];
  for (const item of closure) {
    const srcDir = item._absDir || resolveInside(CATALOG_ROOT, item._dir);
    const destItemDir = resolveInside(absOut, item.id);
    fs.mkdirSync(destItemDir, { recursive: true });

    const files = [];
    for (const rel of item.implementationEntries || []) {
      const srcFile = resolveInside(srcDir, rel, { mustExist: true });
      const destFile = resolveInside(destItemDir, path.basename(rel));
      fs.copyFileSync(srcFile, destFile);
      files.push(path.relative(absOut, destFile).split(path.sep).join("/"));
    }
    exported.push({
      id: item.id,
      category: item.category,
      family: item.family,
      version: item.version,
      license: item.provenance?.license,
      notice: item.provenance?.notice,
      adaptedSha256: item.contentHashes?.adaptedSha256,
      files,
    });
  }

  writeJsonAtomic(path.join(absOut, "export-manifest.json"), {
    schemaVersion: "5.0.0",
    requestedIds: ids,
    exportedCount: exported.length,
    items: exported,
  });

  return { outDir: absOut, count: exported.length, items: exported };
}
