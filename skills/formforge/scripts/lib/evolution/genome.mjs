import { getThresholds } from "../core/config.mjs";
import { validationFailure } from "../core/errors.mjs";

export function createGenome({
  id,
  semanticTag = "button",
  structure = "label-icon",
  surface = "bordered-elevated",
  stateMachine = ["default", "hover", "focus-visible", "active", "disabled"],
  interaction = "spring-press",
  feedback = "translate-y-press",
  radiusPx = 8,
  adapter = "vanilla",
  parents = [],
  seed = "gen-0",
}) {
  const minR = getThresholds().minimumApplicableRadiusPx;
  if (!["button", "a", "input", "select", "details", "dialog"].includes(semanticTag)) {
    throw validationFailure(`Genome must preserve native semantic tag; got '${semanticTag}'`);
  }
  return {
    id,
    version: "1.0.0",
    semanticTag,
    structure,
    surface,
    stateMachine,
    interaction,
    feedback,
    tokens: { radiusPx: Math.max(minR, Number(radiusPx) || minR) },
    adapter,
    genealogy: { parents, mutation: null, seed },
    status: "experimental",
  };
}
