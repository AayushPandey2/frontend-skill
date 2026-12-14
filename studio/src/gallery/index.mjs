import { loadAllCatalogItems, getCatalogItemById } from "../../../skills/formforge/scripts/lib/catalog/load.mjs";
import { exportCatalogSelection } from "../../../skills/formforge/scripts/lib/catalog/export.mjs";

export function queryGallery({ category = "", family = "", q = "", includeAll = true } = {}) {
  let items = loadAllCatalogItems({ includeAllStatuses: includeAll });
  if (category) items = items.filter((i) => i.category === category);
  if (family) items = items.filter((i) => i.family === family);
  if (q) {
    const needle = String(q).toLowerCase();
    items = items.filter(
      (i) =>
        i.id.toLowerCase().includes(needle) ||
        i.summary.toLowerCase().includes(needle) ||
        (i.styleDescriptors || []).some((s) => s.toLowerCase().includes(needle)),
    );
  }
  return {
    total: items.length,
    categories: [...new Set(loadAllCatalogItems({ includeAllStatuses: true }).map((i) => i.category))].sort(),
    items: items.map((i) => ({
      id: i.id,
      category: i.category,
      family: i.family,
      motionClass: i.motionClass,
      validationStatus: i.validationStatus,
      summary: i.summary,
      license: i.provenance?.license || "unknown",
    })),
  };
}

export function readGalleryItem(id) {
  return getCatalogItemById(id);
}

export { exportCatalogSelection };
