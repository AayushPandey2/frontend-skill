import fs from "node:fs";
import path from "node:path";
import { CATALOG_ROOT, resolveInside } from "../core/paths.mjs";
import { readJson } from "../core/io.mjs";
import { validateSchema } from "../core/schema.mjs";
import { getPromotionPolicy } from "../core/config.mjs";
import { loadAllCatalogItems, loadCatalogIndex } from "./load.mjs";
import { computeAdaptedHash } from "./index.mjs";
import { detectDependencyCycles } from "./graph.mjs";
import { buildKnowledgeGraph, validateKnowledgeGraph } from "../intelligence/graph.mjs";

const ALLOWED_LICENSES = new Set(["MIT", "ISC", "CC0-1.0", "Apache-2.0", "BSD-3-Clause", "OFL-1.1"]);

export function validateCatalog(opts = {}) {
  const items = opts.id
    ? loadAllCatalogItems({ includeAllStatuses: true }).filter((x) => x.id === opts.id)
    : loadAllCatalogItems({ includeAllStatuses: true });

  const errors = [];
  const seenIds = new Set();
  const familyMotion = new Map();
  const familyNormalizedImpl = new Map();

  if (opts.id && items.length === 0) {
    errors.push(`Catalog item '${opts.id}' not found`);
    return { valid: false, checked: 0, errors };
  }

  for (const item of items) {
    if (seenIds.has(item.id)) {
      errors.push(`Duplicate catalog ID: ${item.id}`);
    }
    seenIds.add(item.id);

    const { _dir, _absDir, ...rawMeta } = item;
    const schemaRes = validateSchema("catalog-item", rawMeta);
    if (!schemaRes.valid) {
      errors.push(`${item.id}: schema invalid (${schemaRes.errors.join("; ")})`);
    }

    if (!ALLOWED_LICENSES.has(item.provenance?.license)) {
      errors.push(`${item.id}: unsupported or unverified license '${item.provenance?.license}'`);
    }

    const provPath = path.join(_absDir, "provenance.json");
    if (!fs.existsSync(provPath)) {
      errors.push(`${item.id}: missing provenance.json`);
    }

    for (const rel of item.implementationEntries || []) {
      let abs;
      try {
        abs = resolveInside(_absDir, rel, { mustExist: true });
      } catch (e) {
        errors.push(`${item.id}: missing implementation entry '${rel}'`);
        continue;
      }
      const txt = fs.readFileSync(abs, "utf8").replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, "").trim();
      if (!txt) {
        errors.push(`${item.id}: empty implementation file '${rel}'`);
      }
    }

    if (item.demo) {
      try {
        resolveInside(_absDir, item.demo, { mustExist: true });
      } catch {
        errors.push(`${item.id}: missing demo '${item.demo}'`);
      }
    }
    if (item.testCases) {
      try {
        resolveInside(_absDir, item.testCases, { mustExist: true });
      } catch {
        errors.push(`${item.id}: missing testCases '${item.testCases}'`);
      }
    }

    const actualHash = computeAdaptedHash(item);
    if (item.contentHashes?.adaptedSha256 !== actualHash) {
      errors.push(`${item.id}: adaptedSha256 mismatch (expected ${actualHash}, got ${item.contentHashes?.adaptedSha256})`);
    }

    if (item.validationStatus === "accepted" && item.category === "components" && item.family) {
      // Track per-family static/animated split on 10-variant primitive families
      const isPrimitive10 = (item.legacyId || "").startsWith("cmp-");
      if (isPrimitive10) {
        const fc = familyMotion.get(item.family) || { static: 0, animated: 0 };
        if (item.motionClass === "static") fc.static += 1;
        else fc.animated += 1;
        familyMotion.set(item.family, fc);

        const cssEntry = (item.implementationEntries || []).find((e) => e.endsWith(".css"));
        if (cssEntry) {
          const cssRaw = fs.readFileSync(path.join(_absDir, cssEntry), "utf8");
          const norm = cssRaw.replaceAll(item.signatureSelectors?.[0] || item.id, "CLS").trim();
          const set = familyNormalizedImpl.get(item.family) || new Set();
          if (set.has(norm)) {
            errors.push(`${item.id}: duplicate normalized CSS within family '${item.family}'`);
          }
          set.add(norm);
          familyNormalizedImpl.set(item.family, set);
        }
      }
    }
  }

  if (!opts.id) {
    const promo = getPromotionPolicy().perFamilyMotionRule;
    for (const [fam, fc] of familyMotion.entries()) {
      if (fc.static + fc.animated === promo.familySize) {
        if (fc.static < promo.staticMin || fc.static > promo.staticMax || fc.animated < promo.animatedMin || fc.animated > promo.animatedMax) {
          errors.push(`Family '${fam}' motion split ${JSON.stringify(fc)} violates ${promo.staticMin}-${promo.staticMax} static / ${promo.animatedMin}-${promo.animatedMax} animated`);
        }
      }
    }

    const { cycles, missing } = detectDependencyCycles(items);
    for (const c of cycles) errors.push(`Cyclic dependency: ${c.join(" -> ")}`);
    for (const m of missing) errors.push(`Missing dependency: ${m.item} -> ${m.missingDep}`);

    try {
      validateKnowledgeGraph(buildKnowledgeGraph(items));
    } catch (err) {
      errors.push(err.message);
    }

    const idx = loadCatalogIndex();
    if (!idx) {
      errors.push("Missing assets/catalog/index.json (run 'formforge catalog index')");
    } else if (idx.totalItems !== items.length) {
      errors.push(`Stale index.json count (${idx.totalItems} indexed vs ${items.length} on disk)`);
    }
  }

  return {
    valid: errors.length === 0,
    checked: items.length,
    errors,
  };
}
