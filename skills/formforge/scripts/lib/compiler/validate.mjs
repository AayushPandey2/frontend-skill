import { getCapabilities } from "../core/config.mjs";
import { validationFailure } from "../core/errors.mjs";
import { assertSchema } from "../core/schema.mjs";
import { loadAllCatalogItems } from "../catalog/load.mjs";

export function validateDesignIr(ir, opts = {}) {
  assertSchema("design-ir", ir, "design-ir.json");
  const caps = getCapabilities();
  const adapterCap = caps.adapters[ir.adapter];
  if (!adapterCap || adapterCap.status !== "supported") {
    throw validationFailure(`Unsupported or unavailable adapter '${ir.adapter}'`);
  }

  const nodeById = new Map();
  for (const n of ir.nodes) {
    if (nodeById.has(n.id)) {
      throw validationFailure(`Duplicate IR node ID '${n.id}'`);
    }
    nodeById.set(n.id, n);
  }

  // Validate parent references and cycle absence
  for (const n of ir.nodes) {
    if (n.parentId !== null && !nodeById.has(n.parentId)) {
      throw validationFailure(`IR node '${n.id}' references missing parent '${n.parentId}'`);
    }
    const seen = new Set([n.id]);
    let cur = n.parentId;
    while (cur) {
      if (seen.has(cur)) {
        throw validationFailure(`Cycle detected in IR parent chain at '${cur}'`);
      }
      seen.add(cur);
      cur = nodeById.get(cur)?.parentId || null;
    }
    if ((n.tag === "button" || n.role === "primary-cta") && !n.accessibleName) {
      throw validationFailure(`Interactive IR node '${n.id}' lacks accessibleName`);
    }
    for (const act of n.actions || []) {
      if (act.targetId && !nodeById.has(act.targetId)) {
        throw validationFailure(`Action on '${n.id}' targets missing node '${act.targetId}'`);
      }
    }
  }

  const catalogById = new Map((opts.items || loadAllCatalogItems()).map((x) => [x.id, x]));
  for (const n of ir.nodes) {
    if (n.assetRef && !catalogById.has(n.assetRef)) {
      throw validationFailure(`IR node '${n.id}' references unknown catalog asset '${n.assetRef}'`);
    }
  }

  return { valid: true, nodeCount: ir.nodes.length, adapter: ir.adapter };
}
