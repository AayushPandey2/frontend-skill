import { getCatalogItemById } from "../../../skills/formforge/scripts/lib/catalog/load.mjs";

export function inspectItemProvenance(id) {
  const item = getCatalogItemById(id);
  return {
    id: item.id,
    version: item.version,
    validationStatus: item.validationStatus,
    provenance: item.provenance,
    contentHashes: item.contentHashes,
    fallback: item.fallback,
    implementationEntries: item.implementationEntries,
  };
}
