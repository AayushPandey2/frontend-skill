/**
 * Build grounded content blocks strictly from supplied brief facts and task actions.
 * Never fabricates testimonials, client names, or unverified metrics.
 */
function cleanMarkdownText(text) {
  return String(text || "")
    .replace(/^#+\s*/, "")
    .replace(/^[-*]\s*\*\*[^*]+:\*\*\s*/g, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function extractHeadline(brief) {
  const raw = String(brief.rawBrief || "");
  const headingMatch = raw.match(/^#\s+(?:Brief\s+[A-Za-z0-9_-]+\s+[—-]\s+)?(.+)$/m);
  if (headingMatch?.[1]) {
    const clean = cleanMarkdownText(headingMatch[1]);
    return clean.length <= 88 ? clean : clean.slice(0, 88).replace(/\s+\S*$/, "").trim();
  }
  const facts = (brief.contentFacts || []).map(cleanMarkdownText).filter(Boolean);
  const first = facts[0] || cleanMarkdownText(raw);
  return first.length <= 88 ? first : first.slice(0, 88).replace(/\s+\S*$/, "").trim();
}

function extractSummary(brief) {
  const raw = String(brief.rawBrief || "");
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const kept = [];
  for (const line of lines) {
    if (/^#\s+/.test(line)) continue;
    if (/^-\s*\*\*(?:Brief ID|Split|Roadmap|Motion Profile|Anti-Slop Guard):/i.test(line)) continue;
    if (/^-\s*\*\*Required Interactive Features:/i.test(line)) continue;
    const cleaned = cleanMarkdownText(line).replace(/^\d+\.\s*/, "");
    if (cleaned.length >= 12) kept.push(cleaned);
    if (kept.length >= 2) break;
  }
  if (kept.length > 0) {
    const joined = kept.join(" ");
    return joined.length <= 220 ? joined : `${joined.slice(0, 217).replace(/\s+\S*$/, "").trim()}.`;
  }
  const facts = (brief.contentFacts || []).map(cleanMarkdownText).filter(Boolean);
  const tail = facts.slice(1, 3).join(". ") || cleanMarkdownText(brief.primaryUserTask);
  return tail.length <= 220 ? tail : `${tail.slice(0, 217).replace(/\s+\S*$/, "").trim()}.`;
}

export function buildContentPlan(brief) {
  const rawFacts = brief.contentFacts.length > 0 ? brief.contentFacts : [brief.rawBrief];
  const facts = rawFacts.map(cleanMarkdownText).filter(Boolean);
  const headline = extractHeadline(brief);
  const summary = extractSummary(brief);
  const cleanTask = cleanMarkdownText(brief.primaryUserTask);

  return {
    schemaVersion: "5.0.0",
    runId: brief.runId,
    headline,
    summary,
    primaryActionLabel: cleanTask.split(/\s+/).slice(0, 4).join(" ") || "Inspect workspace",
    groundedFacts: facts,
    ungroundedPlaceholdersAllowed: false,
    simulatedDataLabeled: true,
  };
}
