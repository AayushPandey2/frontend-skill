export function runGenomeTournament(candidates) {
  const valid = [];
  const rejected = [];
  const seenSignatures = new Set();

  for (const g of candidates) {
    const sig = `${g.semanticTag}|${g.surface}|${g.interaction}|${g.tokens.radiusPx}`;
    if (!g.stateMachine.includes("focus-visible")) {
      rejected.push({ id: g.id, reason: "Missing focus-visible state" });
      continue;
    }
    if (seenSignatures.has(sig)) {
      rejected.push({ id: g.id, reason: "Cosmetic duplicate of existing variant" });
      continue;
    }
    seenSignatures.add(sig);
    const score = g.stateMachine.length * 0.2 + (g.interaction !== "static" ? 0.3 : 0.1);
    valid.push({ genome: g, score: Number(score.toFixed(4)) });
  }

  valid.sort((a, b) => b.score - a.score || a.genome.id.localeCompare(b.genome.id));
  return {
    winner: valid[0]?.genome || null,
    ranked: valid,
    rejected,
  };
}
