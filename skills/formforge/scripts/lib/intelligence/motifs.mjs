export function selectMotifs(brief, metaphor) {
  const domainMotifs = {
    ai: ["orbital signal nodes", "routing hairline"],
    devtools: ["monospaced registration mark", "terminal cursor rule"],
    finance: ["tabular hairline ledger", "status indicator pill"],
    architecture: ["drafting elevation rule", "numbered plate index"],
    music: ["equalizer pulse bars", "vinyl chapter ring"],
    restaurant: ["menu rule divider", "warm paper grain"],
    research: ["topographic contour", "specimen coordinate tag"],
    gaming: ["reticle frame", "kinetic energy trace"],
  };
  const [primary, secondary] = domainMotifs[brief.domain] || ["modular alignment rule", "interactive state accent"];
  return {
    primary,
    secondary,
    semanticLink: metaphor.primary.link,
  };
}
