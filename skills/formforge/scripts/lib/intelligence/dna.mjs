import { getProfiles, getThresholds } from "../core/config.mjs";
import { sha256 } from "../core/hash.mjs";
import { safeSlug } from "../core/paths.mjs";
import { assertSchema } from "../core/schema.mjs";
import { deriveMetaphors } from "./metaphors.mjs";
import { selectMotifs } from "./motifs.mjs";

const clamp01 = (n) => Math.max(0, Math.min(1, Number(n.toFixed(2))));

export function generateDesignDna(brief, brand = null) {
  const profiles = getProfiles();
  const thresholds = getThresholds();
  const domSpec = profiles.domains[brief.domain] || profiles.domains["general-service"];
  const metaphor = deriveMetaphors(brief);
  const motif = selectMotifs(brief, metaphor);

  const isQuiet = brief.motionProfile === "quiet";
  const isDense = domSpec.density === "compact";
  const isEditorial = ["editorial", "architecture", "fashion", "culture", "portfolio"].includes(brief.domain) || brief.experienceArchetype === "editorial";
  const isTech = ["ai", "devtools", "research", "gaming", "operations", "finance"].includes(brief.domain);

  const traits = {
    symmetry: clamp01(isDense ? 0.72 : isEditorial ? 0.34 : 0.48),
    density: clamp01(isDense ? 0.78 : domSpec.density === "spacious" ? 0.28 : 0.52),
    depth: clamp01(isQuiet ? 0.2 : brief.motionProfile === "immersive" ? 0.75 : 0.45),
    contrast: clamp01(isQuiet || isTech ? 0.85 : 0.72),
    typographicExpressiveness: clamp01(isEditorial ? 0.85 : isDense ? 0.42 : 0.62),
    motionEnergy: clamp01(
      brief.motionProfile === "quiet" ? 0.15 : brief.motionProfile === "product" ? 0.42 : brief.motionProfile === "expressive" ? 0.68 : 0.85,
    ),
    warmth: clamp01(["restaurant", "hospitality", "luxury", "health", "editorial"].includes(brief.domain) ? 0.76 : isTech ? 0.28 : 0.5),
    technicality: clamp01(isTech ? 0.88 : 0.35),
    formality: clamp01(["finance", "legal", "health", "enterprise"].includes(brief.domain) ? 0.82 : 0.48),
    editorialCharacter: clamp01(isEditorial ? 0.86 : 0.4),
  };

  const motionPersonality =
    traits.motionEnergy <= 0.2 ? "restrained-instant"
    : traits.technicality >= 0.7 ? "precise-mechanical"
    : traits.warmth >= 0.65 ? "organic-measured"
    : "crisp-tactile";

  const compositionGrammar =
    traits.symmetry >= 0.65 ? "structured-operational"
    : traits.editorialCharacter >= 0.75 ? "asymmetric-editorial"
    : "modular-split";

  const dna = {
    schemaVersion: "5.0.0",
    id: `${safeSlug(brief.domain)}-${safeSlug(brief.id)}`,
    runId: brief.runId,
    producer: "formforge/intelligence/dna",
    inputDigest: sha256(brief),
    createdAt: new Date().toISOString(),
    visualThesis: `${metaphor.primary.mechanism} calibrated for ${brief.primaryUserTask}`,
    principles: [
      `Express domain identity through ${motif.primary}.`,
      traits.density >= 0.7 ? "Keep operational information dense and scannable." : "Preserve deliberate whitespace around focal specimens.",
      `Maintain >=${thresholds.minimumApplicableRadiusPx}px rounded geometry on applicable surfaced controls.`,
    ],
    traits,
    traitSources: {
      density: `domain:${brief.domain}`,
      motionEnergy: `motionProfile:${brief.motionProfile}`,
      technicality: `domain:${brief.domain}`,
      editorialCharacter: `archetype:${brief.experienceArchetype}`,
    },
    motif,
    tone: brand?.tone || (traits.warmth >= 0.6 ? "warm-authoritative" : "precise-direct"),
    motionPersonality,
    compositionGrammar,
    avoid: [
      "unmotivated-gradient-hero",
      "repeated-identical-card-grid",
      "placeholder-copy",
      ...(traits.technicality < 0.5 ? ["unneeded-webgl-shader"] : []),
    ],
    userPins: {
      minimumApplicableRadiusPx: thresholds.minimumApplicableRadiusPx,
      ...(brief.userPins || {}),
    },
  };

  return assertSchema("design-dna", dna, "plan/design-dna.json");
}
