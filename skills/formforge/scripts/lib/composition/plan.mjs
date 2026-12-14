import { getArchetypeGrammar } from "./grammar.mjs";
import { sequenceNarrative } from "./narrative.mjs";
import { buildSectionNodes } from "./sections.mjs";
import { buildResponsivePlan } from "./responsive.mjs";

export function buildCompositionPlan(brief, dna, selectedItems) {
  const grammar = getArchetypeGrammar(brief.experienceArchetype);
  const narrative = sequenceNarrative(brief, grammar);
  const sections = buildSectionNodes(narrative, selectedItems, grammar);
  const responsive = buildResponsivePlan(sections, grammar);

  return {
    schemaVersion: "5.0.0",
    runId: brief.runId,
    archetype: brief.experienceArchetype,
    grammar: grammar.id,
    compositionGrammar: dna.compositionGrammar,
    sections,
    responsive,
  };
}
