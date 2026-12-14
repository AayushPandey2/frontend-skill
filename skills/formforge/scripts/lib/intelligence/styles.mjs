import { loadAllCatalogItems } from "../catalog/load.mjs";

export function loadStyleRecords(items = loadAllCatalogItems()) {
  return items.filter((x) => x.category === "styles");
}

export function scoreStyleAgainstDna(styleItem, dna, brief) {
  const spec = styleItem.spec || {};
  const slug = spec.slug || styleItem.semanticRole || styleItem.id;
  let score = 0.5;
  if (slug === "editorial" && dna.traits.editorialCharacter >= 0.7) score += 0.35;
  if (slug === "technical" && dna.traits.technicality >= 0.7) score += 0.35;
  if (slug === "dashboard" && dna.traits.density >= 0.7) score += 0.35;
  if (slug === "minimal" && dna.traits.motionEnergy <= 0.3) score += 0.3;
  if (slug === "expressive" && dna.traits.motionEnergy >= 0.6) score += 0.3;
  if (slug === "commerce" && brief.experienceArchetype === "commerce") score += 0.35;
  if (slug === "documentation" && brief.experienceArchetype === "documentation") score += 0.35;
  if (slug === "mobile" && brief.experienceArchetype === "mobile") score += 0.35;
  if (slug === "immersive" && brief.experienceArchetype === "immersive") score += 0.35;
  if (slug === "product-led" && brief.experienceArchetype === "marketing") score += 0.25;
  return Math.min(1, Number(score.toFixed(3)));
}
