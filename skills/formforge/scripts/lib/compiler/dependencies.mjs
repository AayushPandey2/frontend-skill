import { resolveDependencyClosure } from "../catalog/graph.mjs";

export function resolveIrDependencies(ir, selectedItems = []) {
  const seedIds = new Set(selectedItems.map((x) => x.id));
  for (const n of ir.nodes) {
    if (n.assetRef) seedIds.add(n.assetRef);
  }
  return resolveDependencyClosure([...seedIds]);
}
