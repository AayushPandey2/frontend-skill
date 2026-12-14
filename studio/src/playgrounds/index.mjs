import { normalizeBrief } from "../../../skills/formforge/scripts/lib/planning/brief.mjs";
import { generateDesignDna } from "../../../skills/formforge/scripts/lib/intelligence/dna.mjs";
import { solveJointSelection } from "../../../skills/formforge/scripts/lib/selection/solve.mjs";
import { buildTokenSystem } from "../../../skills/formforge/scripts/lib/tokens/export.mjs";

export function evaluateTokenPlayground({ rawBrief = "Studio design preview", motionProfile = "product" } = {}) {
  const brief = normalizeBrief({ rawBrief, motionProfile });
  const dna = generateDesignDna(brief, { name: "Studio Preview" });
  const solved = solveJointSelection(brief, dna);
  const tokens = buildTokenSystem(solved.chosenItems, dna, { name: "Studio Preview" });
  return {
    briefId: brief.id,
    domain: brief.domain,
    archetype: brief.experienceArchetype,
    motionProfile: brief.motionProfile,
    dna,
    selectedIds: solved.chosenItems.map((x) => x.id),
    contrastChecks: tokens.contrastChecks,
    css: tokens.css,
    dtcg: tokens.dtcg,
  };
}
