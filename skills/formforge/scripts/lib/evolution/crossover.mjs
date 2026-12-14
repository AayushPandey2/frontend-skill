import { validationFailure } from "../core/errors.mjs";
import { createGenome } from "./genome.mjs";

export function crossoverGenomes(parentA, parentB, id = null) {
  if (parentA.semanticTag !== parentB.semanticTag) {
    throw validationFailure(`Incompatible genome semantic tags: ${parentA.semanticTag} vs ${parentB.semanticTag}`);
  }
  return createGenome({
    id: id || `${parentA.id}-x-${parentB.id}`,
    semanticTag: parentA.semanticTag,
    structure: parentA.structure,
    surface: parentB.surface,
    stateMachine: [...new Set([...parentA.stateMachine, ...parentB.stateMachine])],
    interaction: parentB.interaction,
    feedback: parentA.feedback,
    radiusPx: Math.round((parentA.tokens.radiusPx + parentB.tokens.radiusPx) / 2),
    adapter: parentA.adapter,
    parents: [parentA.id, parentB.id],
    seed: "crossover",
  });
}
