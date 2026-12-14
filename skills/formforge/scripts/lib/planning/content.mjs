/**
 * Build grounded content blocks strictly from supplied brief facts and task actions.
 * Never fabricates testimonials, client names, or unverified metrics.
 */
export function buildContentPlan(brief) {
  const facts = brief.contentFacts.length > 0 ? brief.contentFacts : [brief.rawBrief];
  const headline = facts[0].slice(0, 88);
  const summary = facts.slice(1).join(". ") || brief.primaryUserTask;

  return {
    schemaVersion: "5.0.0",
    runId: brief.runId,
    headline,
    summary,
    primaryActionLabel: brief.primaryUserTask.split(/\s+/).slice(0, 4).join(" "),
    groundedFacts: facts,
    ungroundedPlaceholdersAllowed: false,
    simulatedDataLabeled: true,
  };
}
