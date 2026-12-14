import { getCompatibility } from "../core/config.mjs";
import { validationFailure } from "../core/errors.mjs";
import { loadAllCatalogItems } from "../catalog/load.mjs";

export function buildKnowledgeGraph(items = loadAllCatalogItems()) {
  const nodes = new Map();
  const edges = [];

  for (const item of items) {
    nodes.set(item.id, {
      id: item.id,
      type: item.category,
      family: item.family,
      geometry: item.geometry,
      paletteSupport: item.paletteSupport,
    });
    for (const dep of item.dependencies || []) {
      edges.push({
        from: item.id,
        to: dep,
        type: "requires",
        evidenceLevel: "deterministic",
        rationale: "Declared package dependency",
      });
    }
    if (item.category === "styles" && item.spec) {
      const s = item.spec;
      for (const targetId of [s.recommended_palette, s.recommended_typography, s.recommended_background, s.recommended_layout]) {
        if (targetId && items.some((x) => x.id === targetId)) {
          edges.push({
            from: item.id,
            to: targetId,
            type: "suits",
            evidenceLevel: "editorial-prior",
            rationale: `Recommended pairing for style ${item.id}`,
          });
          edges.push({
            from: item.id,
            to: targetId,
            type: "compatible-with",
            evidenceLevel: "editorial-prior",
            rationale: `Compatible pairing for style ${item.id}`,
          });
          edges.push({
            from: targetId,
            to: item.id,
            type: "compatible-with",
            evidenceLevel: "editorial-prior",
            rationale: `Symmetric pairing for style ${item.id}`,
          });
        }
      }
    }
  }

  return { nodes, edges };
}

export function validateKnowledgeGraph(graph) {
  const compat = getCompatibility();
  const errors = [];

  for (const e of graph.edges) {
    if (!compat.edgeTypes.includes(e.type)) {
      errors.push(`Unknown edge type '${e.type}'`);
    }
    if (!graph.nodes.has(e.from) || !graph.nodes.has(e.to)) {
      errors.push(`Edge references missing node: ${e.from} -> ${e.to}`);
    }
    if (compat.symmetricEdges.includes(e.type)) {
      const rev = graph.edges.some((x) => x.from === e.to && x.to === e.from && x.type === e.type);
      if (!rev) {
        errors.push(`Symmetric edge '${e.type}' missing reverse: ${e.from} <-> ${e.to}`);
      }
    }
  }

  // Cycle check for 'requires'
  const adj = new Map();
  for (const e of graph.edges) {
    if (e.type !== "requires") continue;
    if (!adj.has(e.from)) adj.set(e.from, []);
    adj.get(e.from).push(e.to);
  }
  const visiting = new Set();
  const visited = new Set();
  function dfs(n) {
    if (visited.has(n)) return;
    if (visiting.has(n)) {
      errors.push(`Cycle detected in 'requires' graph at ${n}`);
      return;
    }
    visiting.add(n);
    for (const nxt of adj.get(n) || []) dfs(nxt);
    visiting.delete(n);
    visited.add(n);
  }
  for (const id of adj.keys()) dfs(id);

  if (errors.length) {
    throw validationFailure(`Knowledge graph invalid: ${errors.join("; ")}`, { errors });
  }
  return { valid: true, nodeCount: graph.nodes.size, edgeCount: graph.edges.length };
}
