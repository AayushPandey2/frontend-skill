import { makeFinding } from "../evidence/report.mjs";

/**
 * Context-aware copy linter: flags placeholders, ungrounded hype claims, repeated headings,
 * and vague CTAs while avoiding false positives on legitimate technical terminology.
 */
export function lintCopyContextually(snapshot, brief = {}) {
  const bad = [];
  const text = String(snapshot.bodyText || "");
  const patterns = [
    { id: "placeholder", re: /\blorem ipsum\b|\bTODO\b|insert (?:copy|title) here|\[NEED[^\]]*\]/i },
    { id: "slop-phrase", re: /unlock your potential|revolutionize your workflow|in today's fast[- ]paced world/i },
    { id: "ungrounded-superlative", re: /world's (?:first|best)|#1 (?:platform|solution)/i },
    { id: "fabricated-social-proof", re: /trusted by [\d,]+\+?\s+(?:companies|users|teams)/i },
  ];

  for (const p of patterns) {
    if (p.re.test(text) && !String(brief.rawBrief || "").match(p.re)) {
      bad.push({ type: p.id, match: text.match(p.re)?.[0] });
    }
  }

  const headings = (snapshot.headings || []).map((h) => h.trim()).filter(Boolean);
  if (headings.length !== new Set(headings).size) {
    bad.push({ type: "repeated-heading", headings });
  }

  for (const c of snapshot.controls || []) {
    if (c.visible && /^(click here|button|cta|submit)$/i.test(c.text.trim())) {
      bad.push({ type: "vague-cta", selector: c.selector, text: c.text });
    }
  }
  return bad;
}

export function inspectStaticCopy(ctx) {
  const issues = lintCopyContextually(ctx.snapshot, ctx.brief);
  return makeFinding({
    ruleId: "CPY-001",
    inspectorId: "static/copy",
    status: issues.length === 0 ? "PASS" : "FAIL",
    route: ctx.route,
    viewport: ctx.viewport,
    observed: { issues },
    expected: "Grounded domain copy with zero placeholders, fabricated metrics, repeated headings, or vague CTAs",
    evidencePointer: ctx.evidenceFile,
    evidenceHash: ctx.evidenceHash,
    reproducibleConditions: ctx.conditions,
    correctionHint: "Replace flagged copy with grounded, action-specific text",
  });
}
