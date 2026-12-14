import { createPrng } from "../procedural/random.mjs";
import { getThresholds } from "../core/config.mjs";

const INTERACTIONS = ["spring-press", "magnetic-nudge", "underline-sweep", "focus-ring-expand"];
const SURFACES = ["bordered-elevated", "soft-filled", "outlined-hairline", "ghost-tinted"];

export function mutateGenome(parent, dimension = "interaction", seed = "mut-1") {
  const rand = createPrng(seed);
  const minR = getThresholds().minimumApplicableRadiusPx;
  const child = structuredClone(parent);
  child.id = `${parent.id}-m-${seed}`;
  child.genealogy = { parents: [parent.id], mutation: dimension, seed };

  if (dimension === "interaction") {
    const pool = INTERACTIONS.filter((x) => x !== parent.interaction);
    child.interaction = pool[Math.floor(rand() * pool.length)];
  } else if (dimension === "surface") {
    const pool = SURFACES.filter((x) => x !== parent.surface);
    child.surface = pool[Math.floor(rand() * pool.length)];
  } else if (dimension === "radiusPx") {
    child.tokens.radiusPx = Math.max(minR, Math.round(minR + rand() * 10));
  }
  return child;
}
