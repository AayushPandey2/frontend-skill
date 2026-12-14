export function sequenceNarrative(brief, grammar) {
  const facts = brief.contentFacts.length ? brief.contentFacts : [brief.rawBrief];
  const seenFunctions = new Set();
  const chapters = [];

  for (let i = 0; i < grammar.sectionPattern.length; i++) {
    const role = grammar.sectionPattern[i];
    if (seenFunctions.has(role)) continue;
    seenFunctions.add(role);
    chapters.push({
      id: `sec-${i + 1}-${role}`,
      order: i + 1,
      role,
      purpose: i === 0
        ? `Establish ${brief.domain} context and enable '${brief.primaryUserTask}'`
        : `Deliver ${role.replace(/-/g, " ")} grounded in brief facts`,
      contentSlice: facts[i] || brief.primaryUserTask,
      ctaAllowed: i === 0 || i === grammar.sectionPattern.length - 1,
    });
  }
  return chapters;
}
