/**
 * Structural divergence evaluator and scope-aware exploration policy for Formforge v6.0.0-alpha.3.
 *
 * - Node.js >=18.18.0 ESM ONLY, zero third-party runtime dependencies.
 * - Evaluates structural divergence strictly across non-color structural feature groups.
 * - Never generates artistic concepts algorithmically; evaluates coding-agent supplied concepts.
 */

export const NON_COLOR_DIVERGENCE_THRESHOLD = 0.35;

export const STRUCTURAL_FEATURE_GROUPS = Object.freeze([
  "primaryLayoutStrategy",
  "sectionSequencing",
  "informationHierarchy",
  "navigationStrategy",
  "mediaPlacement",
  "typographicHierarchy",
  "componentComposition",
  "responsiveBehavior",
  "interactionArchitecture",
  "motionPhilosophy",
]);

export const MIN_COMPARABLE_FEATURE_GROUPS = 3;

export const DIVERGENCE_DISCLAIMER =
  "The structural divergence threshold (0.35) is a structural exploration heuristic for detecting shallow palette-only clones across non-color architecture dimensions, not a measure of aesthetic originality or design quality.";

const VALID_SCOPES = new Set([
  "greenfield",
  "major-redesign",
  "section-redesign",
  "feature-addition",
  "incremental",
  "polish",
  "bugfix",
]);

const VALID_BUDGET_MODES = new Set(["standard", "tight"]);

const STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "based",
  "be",
  "by",
  "design",
  "for",
  "from",
  "in",
  "into",
  "is",
  "it",
  "its",
  "layout",
  "of",
  "on",
  "or",
  "pattern",
  "style",
  "system",
  "that",
  "the",
  "their",
  "this",
  "to",
  "using",
  "via",
  "with",
]);

/**
 * Pure color / palette terms stripped from structural tokens so palette-only
 * rewrites never inflate structural divergence.
 */
const COLOR_NOISE_WORDS = new Set([
  "accent",
  "amber",
  "aqua",
  "azure",
  "background",
  "beige",
  "black",
  "blue",
  "bronze",
  "brown",
  "burgundy",
  "charcoal",
  "cobalt",
  "color",
  "colors",
  "colour",
  "colours",
  "cool",
  "copper",
  "coral",
  "cream",
  "crimson",
  "cyan",
  "dark",
  "emerald",
  "foreground",
  "fuchsia",
  "gold",
  "golden",
  "gray",
  "green",
  "grey",
  "hex",
  "hue",
  "indigo",
  "ivory",
  "jade",
  "lavender",
  "light",
  "lime",
  "magenta",
  "maroon",
  "mint",
  "monochrome",
  "navy",
  "neutral",
  "obsidian",
  "ochre",
  "olive",
  "orange",
  "palette",
  "pastel",
  "peach",
  "pink",
  "plum",
  "purple",
  "red",
  "rose",
  "ruby",
  "sage",
  "salmon",
  "sand",
  "sapphire",
  "scarlet",
  "silver",
  "slate",
  "stone",
  "surface",
  "tan",
  "taupe",
  "teal",
  "terracotta",
  "theme",
  "tinted",
  "turquoise",
  "violet",
  "warm",
  "white",
  "yellow",
  "zinc",
]);

/**
 * Phrase-level canonical synonym rules (applied before tokenization).
 * Order matters: longer, more specific phrases first.
 */
const PHRASE_SYNONYMS = Object.freeze([
  // Navigation synonyms
  [/\b(?:top\s+header\s+navigation|header\s+navigation|top\s+navigation|top\s+nav|header\s+nav|horizontal\s+navbar|top\s+bar|navbar)\b/g, " nav_top "],
  [/\b(?:left\s+sidebar\s+navigation|sidebar\s+navigation|vertical\s+sidebar|left\s+sidebar|side\s+navigation|side\s+nav|left\s+rail|rail\s+nav|navigation\s+rail|persistent\s+sidebar)\b/g, " nav_sidebar "],
  [/\b(?:bottom\s+tab\s+bar|bottom\s+navigation|bottom\s+nav|bottom\s+bar|tab\s+bar|bottom\s+tabs)\b/g, " nav_bottom "],
  [/\b(?:command\s+palette|quick\s+switcher|cmd\s*k|command\s+bar)\b/g, " nav_command "],
  [/\b(?:hamburger\s+menu|collapsible\s+drawer|off[\s-]?canvas\s+drawer|slide[\s-]?out\s+drawer|drawer\s+nav)\b/g, " nav_drawer "],
  [/\b(?:minimal\s+floating\s+nav|floating\s+pill\s+nav|floating\s+nav|sticky\s+header)\b/g, " nav_floating "],
  [/\b(?:breadcrumb\s+trail|breadcrumbs|tree\s+navigation|doc\s+tree|sidebar\s+toc)\b/g, " nav_tree "],

  // Primary layout synonyms
  [/\b(?:asymmetrical|asymmetric|off[\s-]?balance|unbalanced\s+grid)\b/g, " layout_asymmetric "],
  [/\b(?:symmetrical|symmetric|centred|centered\s+column|balanced\s+grid)\b/g, " layout_symmetric "],
  [/\b(?:bento\s+grid|bento\s+box|modular\s+tile\s+grid|tile\s+grid|bento)\b/g, " layout_bento "],
  [/\b(?:split[\s-]?screen|two[\s-]?column|2[\s-]?column|dual[\s-]?pane|side[\s-]?by[\s-]?side)\b/g, " layout_split "],
  [/\b(?:three[\s-]?column|3[\s-]?column|tri[\s-]?pane|three[\s-]?pane)\b/g, " layout_three_col "],
  [/\b(?:collapses?\s+to\s+single\s+column(?:\s+on\s+mobile)?|stacks?\s+vertically|vertical\s+stacking\s+on\s+mobile|linear\s+stack)\b/g, " resp_stack "],
  [/\b(?:single[\s-]?column|1[\s-]?column|one[\s-]?column|linear\s+flow|vertical\s+stack)\b/g, " layout_single_col "],
  [/\b(?:editorial\s+grid|magazine\s+grid|swiss\s+grid|multi[\s-]?column\s+editorial|12[\s-]?column\s+grid)\b/g, " layout_editorial_grid "],
  [/\b(?:full[\s-]?bleed|edge[\s-]?to[\s-]?edge|full[\s-]?viewport|full[\s-]?screen)\b/g, " layout_full_bleed "],
  [/\b(?:masonry\s+grid|staggered\s+grid|waterfall\s+grid|masonry)\b/g, " layout_masonry "],
  [/\b(?:app\s+shell|multi[\s-]?pane\s+workspace|operational\s+workspace|workbench|dashboard\s+shell)\b/g, " layout_workspace "],
  [/\b(?:horizontal\s+scroll|filmstrip|carousel\s+track|horizontal\s+gallery)\b/g, " layout_horizontal_scroll "],

  // Typography synonyms
  [/\b(?:high[\s-]?contrast\s+serif|editorial\s+serif|display\s+serif|serif\s+display|serif\s+headlines?)\b/g, " type_serif_display "],
  [/\b(?:neo[\s-]?grotesque|geometric\s+sans|grotesque\s+sans|clean\s+sans|sans[\s-]?serif)\b/g, " type_sans "],
  [/\b(?:tabular\s+mono|tabular\s+numerals|monospace\s+data|monospace|mono\s+labels?)\b/g, " type_mono "],
  [/\b(?:oversized\s+display|monumental\s+type|monumental\s+scale|giant\s+headline|hero\s+display)\b/g, " scale_monumental "],
  [/\b(?:tight\s+typographic\s+scale|compact\s+type|dense\s+type|utility\s+scale)\b/g, " scale_compact "],

  // Motion synonyms
  [/\b(?:zero\s+motion|no\s+motion|static\s+transitions?|instant\s+state\s+changes?|reduced\s+motion\s+only)\b/g, " motion_none "],
  [/\b(?:subtle\s+micro[\s-]?interactions?|restrained\s+motion|minimal\s+transitions?|functional\s+transitions?)\b/g, " motion_subtle "],
  [/\b(?:scroll[\s-]?driven|scroll[\s-]?linked|parallax\s+depth|choreographed\s+reveals?|cinematic\s+motion|kinetic)\b/g, " motion_choreographed "],
  [/\b(?:spring\s+physics|tactile\s+springs?|physics[\s-]?based)\b/g, " motion_spring "],

  // Media placement synonyms
  [/\b(?:text[\s-]?first|text[\s-]?led|typographic[\s-]?first|minimal\s+imagery)\b/g, " media_text_first "],
  [/\b(?:data\s+visualization|inline\s+charts?|sparklines?|kpi\s+cards?|data\s+tables?)\b/g, " media_data_viz "],
  [/\b(?:framed\s+imagery|inset\s+photography|bordered\s+frames?|gallery\s+plates?)\b/g, " media_framed "],
  [/\b(?:immersive\s+hero\s+media|full[\s-]?width\s+photography|bleed\s+photography|ambient\s+video)\b/g, " media_immersive "],

  // Responsive behavior synonyms
  [/\b(?:mobile[\s-]?first|progressive\s+enhancement)\b/g, " resp_mobile_first "],
  [/\b(?:collapsible\s+panels?|drawer\s+on\s+mobile|adaptive\s+panels?|responsive\s+sheets?)\b/g, " resp_adaptive_panels "],
  [/\b(?:priority[\s-]?plus|horizontal\s+overflow\s+scroll|pinned\s+columns?)\b/g, " resp_priority_table "],
]);

/**
 * Simple singularization for common structural nouns.
 * @param {string} token
 * @returns {string}
 */
function stemToken(token) {
  if (token.length <= 3 || token.includes("_")) return token;
  if (token.endsWith("ies") && token.length > 4) {
    return `${token.slice(0, -3)}y`;
  }
  if (token.endsWith("s") && !token.endsWith("ss") && !token.endsWith("us")) {
    return token.slice(0, -1);
  }
  return token;
}

/**
 * Recursively flatten a structural descriptor value (string, array, or plain object)
 * into raw text fragments, strictly ignoring any nested color/palette keys.
 * @param {unknown} value
 * @returns {string[]}
 */
function extractDescriptorStrings(value) {
  if (typeof value === "string") {
    return [value];
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return [String(value)];
  }
  if (Array.isArray(value)) {
    const out = [];
    for (const item of value) {
      out.push(...extractDescriptorStrings(item));
    }
    return out;
  }
  if (value && typeof value === "object") {
    const out = [];
    for (const [k, v] of Object.entries(value)) {
      const lowerKey = k.toLowerCase();
      if (
        lowerKey.includes("color") ||
        lowerKey.includes("colour") ||
        lowerKey.includes("palette") ||
        lowerKey === "theme" ||
        lowerKey === "hue" ||
        lowerKey === "hex"
      ) {
        continue;
      }
      out.push(...extractDescriptorStrings(v));
    }
    return out;
  }
  return [];
}

/**
 * Normalize a structural feature group descriptor into a canonical Set of non-color tokens.
 * @param {unknown} rawValue
 * @returns {Set<string>}
 */
export function normalizeStructuralDescriptor(rawValue) {
  const fragments = extractDescriptorStrings(rawValue);
  if (fragments.length === 0) {
    return new Set();
  }

  let text = fragments.join(" ").toLowerCase();

  // Strip CSS color functions and hex codes
  text = text.replace(/#[0-9a-f]{3,8}\b/gi, " ");
  text = text.replace(/\b(?:rgb|rgba|hsl|hsla|oklch|oklab|lab|lch)\s*\([^)]*\)/gi, " ");

  // Apply canonical phrase synonyms
  for (const [pattern, replacement] of PHRASE_SYNONYMS) {
    text = text.replace(pattern, replacement);
  }

  // Tokenize keeping canonical underscore identifiers
  const rawTokens = text.split(/[^a-z0-9_]+/).filter(Boolean);
  const tokens = new Set();

  for (const raw of rawTokens) {
    const token = stemToken(raw);
    if (!token || token.length < 2) continue;
    if (STOP_WORDS.has(token)) continue;
    if (COLOR_NOISE_WORDS.has(token)) continue;
    tokens.add(token);
  }

  return tokens;
}

/**
 * Extract the descriptor for a specific structural feature group from a candidate concept.
 * Strictly ignores palette/color fields.
 * @param {Record<string, unknown>} candidate
 * @param {string} group
 * @returns {unknown}
 */
function getCandidateGroupValue(candidate, group) {
  if (!candidate || typeof candidate !== "object") return undefined;
  const containers = [
    candidate.structuralProfile,
    candidate.structure,
    candidate.structuralDescriptors,
    candidate,
  ];
  for (const container of containers) {
    if (
      container &&
      typeof container === "object" &&
      !Array.isArray(container) &&
      Object.prototype.hasOwnProperty.call(container, group) &&
      container[group] !== undefined &&
      container[group] !== null
    ) {
      return container[group];
    }
  }
  return undefined;
}

/**
 * Compute Jaccard distance between two token sets (0 = identical, 1 = disjoint).
 * @param {Set<string>} setA
 * @param {Set<string>} setB
 * @returns {{ distance: number, sharedTokens: string[], uniqueToA: string[], uniqueToB: string[] }}
 */
function jaccardDistance(setA, setB) {
  const sharedTokens = [];
  const uniqueToA = [];
  const uniqueToB = [];

  for (const t of setA) {
    if (setB.has(t)) {
      sharedTokens.push(t);
    } else {
      uniqueToA.push(t);
    }
  }
  for (const t of setB) {
    if (!setA.has(t)) {
      uniqueToB.push(t);
    }
  }

  const unionSize = sharedTokens.length + uniqueToA.length + uniqueToB.length;
  const distance = unionSize === 0 ? 0 : 1 - sharedTokens.length / unionSize;

  return {
    distance: Math.round(distance * 10000) / 10000,
    sharedTokens: sharedTokens.sort(),
    uniqueToA: uniqueToA.sort(),
    uniqueToB: uniqueToB.sort(),
  };
}

/**
 * Evaluate scope-aware concept exploration requirements (TC-04).
 *
 * @param {{
 *   scope: string,
 *   budgetMode?: string,
 *   candidateCount?: number,
 *   tightBudgetReason?: string | null,
 * }} params
 */
export function evaluateScopeExploration({
  scope,
  budgetMode = "standard",
  candidateCount = 0,
  tightBudgetReason = null,
} = {}) {
  const normalizedScope = typeof scope === "string" ? scope.trim() : "";
  const normalizedBudget = typeof budgetMode === "string" ? budgetMode.trim() : "standard";
  const count = Number.isInteger(candidateCount) && candidateCount >= 0 ? candidateCount : 0;
  const hasTightReason = typeof tightBudgetReason === "string" && tightBudgetReason.trim().length > 0;

  if (!VALID_SCOPES.has(normalizedScope)) {
    return {
      valid: false,
      scope: normalizedScope || null,
      budgetMode: normalizedBudget,
      candidateCount: count,
      minRequired: 0,
      recommended: 0,
      multiConceptRequired: false,
      bypassed: false,
      tightBudgetExceptionApplied: false,
      status: "INVALID_SCOPE",
      reason: `Unknown exploration scope "${normalizedScope}". Expected one of: ${[...VALID_SCOPES].join(", ")}.`,
    };
  }

  if (!VALID_BUDGET_MODES.has(normalizedBudget)) {
    return {
      valid: false,
      scope: normalizedScope,
      budgetMode: normalizedBudget,
      candidateCount: count,
      minRequired: 0,
      recommended: 0,
      multiConceptRequired: false,
      bypassed: false,
      tightBudgetExceptionApplied: false,
      status: "INVALID_BUDGET_MODE",
      reason: `Unknown budget mode "${normalizedBudget}". Expected "standard" or "tight".`,
    };
  }

  // Small-edit scopes: direct implementation, bypasses 3-concept requirement
  if (normalizedScope === "incremental" || normalizedScope === "polish" || normalizedScope === "bugfix") {
    return {
      valid: true,
      scope: normalizedScope,
      budgetMode: normalizedBudget,
      candidateCount: count,
      minRequired: 0,
      recommended: 1,
      multiConceptRequired: false,
      bypassed: true,
      tightBudgetExceptionApplied: false,
      status: "BYPASSED",
      reason: `Scope "${normalizedScope}" uses direct implementation and bypasses multi-concept divergence exploration.`,
    };
  }

  // Focused variant scopes: 1-2 focused variants
  if (normalizedScope === "section-redesign" || normalizedScope === "feature-addition") {
    const valid = count >= 1;
    return {
      valid,
      scope: normalizedScope,
      budgetMode: normalizedBudget,
      candidateCount: count,
      minRequired: 1,
      recommended: normalizedBudget === "tight" ? 1 : 2,
      multiConceptRequired: false,
      bypassed: false,
      tightBudgetExceptionApplied: false,
      status: valid ? "PASS" : "INSUFFICIENT_CANDIDATES",
      reason: valid
        ? `Scope "${normalizedScope}" accepts 1–2 focused variants (${count} supplied).`
        : `Scope "${normalizedScope}" requires at least 1 focused concept variant (received ${count}).`,
    };
  }

  // Broad scopes: greenfield, major-redesign
  if (normalizedBudget === "tight") {
    if (count >= 3) {
      return {
        valid: true,
        scope: normalizedScope,
        budgetMode: normalizedBudget,
        candidateCount: count,
        minRequired: 1,
        recommended: 2,
        multiConceptRequired: true,
        bypassed: false,
        tightBudgetExceptionApplied: false,
        status: "PASS",
        reason: `Scope "${normalizedScope}" supplied ${count} concepts, meeting full exploration standards even under tight budget.`,
      };
    }

    if (count >= 1 && count <= 2) {
      if (hasTightReason) {
        return {
          valid: true,
          scope: normalizedScope,
          budgetMode: normalizedBudget,
          candidateCount: count,
          minRequired: 1,
          recommended: 2,
          multiConceptRequired: count >= 2,
          bypassed: false,
          tightBudgetExceptionApplied: true,
          status: "TIGHT_BUDGET_EXCEPTION",
          reason: `Scope "${normalizedScope}" in tight budget mode permits ${count} concept(s) under documented exception: ${tightBudgetReason.trim()}`,
        };
      }
      return {
        valid: false,
        scope: normalizedScope,
        budgetMode: normalizedBudget,
        candidateCount: count,
        minRequired: 3,
        recommended: 3,
        multiConceptRequired: true,
        bypassed: false,
        tightBudgetExceptionApplied: false,
        status: "TIGHT_BUDGET_REASON_REQUIRED",
        reason: `Scope "${normalizedScope}" in tight budget mode allows 1–2 concepts only when an explicit tightBudgetReason is documented.`,
      };
    }

    return {
      valid: false,
      scope: normalizedScope,
      budgetMode: normalizedBudget,
      candidateCount: count,
      minRequired: 1,
      recommended: 2,
      multiConceptRequired: true,
      bypassed: false,
      tightBudgetExceptionApplied: false,
      status: "INSUFFICIENT_CANDIDATES",
      reason: `Scope "${normalizedScope}" requires at least 1 concept even under tight budget (received ${count}).`,
    };
  }

  // Standard budget for greenfield / major-redesign: 3 materially distinct concepts
  const valid = count >= 3;
  return {
    valid,
    scope: normalizedScope,
    budgetMode: normalizedBudget,
    candidateCount: count,
    minRequired: 3,
    recommended: 3,
    multiConceptRequired: true,
    bypassed: false,
    tightBudgetExceptionApplied: false,
    status: valid ? "PASS" : "INSUFFICIENT_CANDIDATES",
    reason: valid
      ? `Scope "${normalizedScope}" in standard budget mode meets the 3-concept exploration requirement (${count} supplied).`
      : `Scope "${normalizedScope}" in standard budget mode requires at least 3 materially distinct concepts (received ${count}).`,
  };
}

/**
 * Evaluate structural divergence across candidate concepts strictly excluding color/palette fields.
 *
 * @param {{
 *   candidates?: Array<Record<string, unknown>>,
 *   scope?: string,
 *   budgetMode?: string,
 *   threshold?: number,
 *   tightBudgetReason?: string | null,
 * }} params
 */
export function evaluateDivergence({
  candidates = [],
  scope = "greenfield",
  budgetMode = "standard",
  threshold = NON_COLOR_DIVERGENCE_THRESHOLD,
  tightBudgetReason = null,
} = {}) {
  const list = Array.isArray(candidates) ? candidates : [];
  const effectiveThreshold =
    typeof threshold === "number" && Number.isFinite(threshold) && threshold >= 0 && threshold <= 1
      ? threshold
      : NON_COLOR_DIVERGENCE_THRESHOLD;

  const scopeExploration = evaluateScopeExploration({
    scope,
    budgetMode,
    candidateCount: list.length,
    tightBudgetReason,
  });

  // Bypass for small-edit scopes (incremental, polish, bugfix)
  if (scopeExploration.bypassed) {
    return {
      status: "BYPASSED",
      code: null,
      scope: scopeExploration.scope,
      budgetMode: scopeExploration.budgetMode,
      threshold: effectiveThreshold,
      aggregateScore: null,
      minPairScore: null,
      candidateCount: list.length,
      candidatePairs: [],
      scopeExploration,
      reason: scopeExploration.reason,
      disclaimer: DIVERGENCE_DISCLAIMER,
    };
  }

  // Invalid scope or budget mode
  if (scopeExploration.status === "INVALID_SCOPE" || scopeExploration.status === "INVALID_BUDGET_MODE") {
    return {
      status: "INCOMPLETE_COMPARISON",
      code: "INCOMPLETE_COMPARISON",
      scope: scopeExploration.scope,
      budgetMode: scopeExploration.budgetMode,
      threshold: effectiveThreshold,
      aggregateScore: null,
      minPairScore: null,
      candidateCount: list.length,
      candidatePairs: [],
      scopeExploration,
      reason: scopeExploration.reason,
      disclaimer: DIVERGENCE_DISCLAIMER,
    };
  }

  // Single candidate permitted by scope/budget (e.g. tight budget with documented reason, or section-redesign)
  if (list.length < 2) {
    if (scopeExploration.valid) {
      return {
        status: "BYPASSED",
        code: null,
        scope: scopeExploration.scope,
        budgetMode: scopeExploration.budgetMode,
        threshold: effectiveThreshold,
        aggregateScore: null,
        minPairScore: null,
        candidateCount: list.length,
        candidatePairs: [],
        scopeExploration,
        reason: `Pairwise divergence bypassed because ${scopeExploration.reason}`,
        disclaimer: DIVERGENCE_DISCLAIMER,
      };
    }

    return {
      status: "INCOMPLETE_COMPARISON",
      code: "INCOMPLETE_COMPARISON",
      scope: scopeExploration.scope,
      budgetMode: scopeExploration.budgetMode,
      threshold: effectiveThreshold,
      aggregateScore: null,
      minPairScore: null,
      candidateCount: list.length,
      candidatePairs: [],
      scopeExploration,
      reason: scopeExploration.reason,
      disclaimer: DIVERGENCE_DISCLAIMER,
    };
  }

  // Pre-normalize structural feature groups for each candidate
  const normalizedCandidates = list.map((candidate, idx) => {
    const id =
      candidate && typeof candidate.id === "string" && candidate.id.trim().length > 0
        ? candidate.id.trim()
        : `candidate-${idx + 1}`;
    /** @type {Record<string, Set<string>>} */
    const groups = {};
    for (const group of STRUCTURAL_FEATURE_GROUPS) {
      groups[group] = normalizeStructuralDescriptor(getCandidateGroupValue(candidate, group));
    }
    return { id, groups };
  });

  // Compute pairwise Jaccard distances across comparable structural feature groups
  const candidatePairs = [];
  let hasIncompletePair = false;

  for (let i = 0; i < normalizedCandidates.length; i += 1) {
    for (let j = i + 1; j < normalizedCandidates.length; j += 1) {
      const a = normalizedCandidates[i];
      const b = normalizedCandidates[j];
      const comparedFeatureGroups = [];
      const missingFeatureGroups = [];
      const groupDifferences = {};

      for (const group of STRUCTURAL_FEATURE_GROUPS) {
        const setA = a.groups[group];
        const setB = b.groups[group];
        if (setA.size > 0 && setB.size > 0) {
          comparedFeatureGroups.push(group);
          groupDifferences[group] = jaccardDistance(setA, setB);
        } else {
          missingFeatureGroups.push(group);
        }
      }

      if (comparedFeatureGroups.length < MIN_COMPARABLE_FEATURE_GROUPS) {
        hasIncompletePair = true;
        candidatePairs.push({
          pair: [a.id, b.id],
          comparedFeatureGroups,
          groupDifferences,
          missingFeatureGroups,
          score: null,
          status: "INCOMPLETE_COMPARISON",
        });
      } else {
        const sum = comparedFeatureGroups.reduce(
          (acc, group) => acc + groupDifferences[group].distance,
          0,
        );
        const score = Math.round((sum / comparedFeatureGroups.length) * 10000) / 10000;
        const pairStatus = score >= effectiveThreshold ? "PASS" : "SHALLOW_COLOR_CLONE";
        candidatePairs.push({
          pair: [a.id, b.id],
          comparedFeatureGroups,
          groupDifferences,
          missingFeatureGroups,
          score,
          status: pairStatus,
        });
      }
    }
  }

  // If any pair lacks enough comparable non-color descriptors, do not fabricate a score
  if (hasIncompletePair) {
    return {
      status: "INCOMPLETE_COMPARISON",
      code: "INCOMPLETE_COMPARISON",
      scope: scopeExploration.scope,
      budgetMode: scopeExploration.budgetMode,
      threshold: effectiveThreshold,
      aggregateScore: null,
      minPairScore: null,
      candidateCount: list.length,
      candidatePairs,
      scopeExploration,
      reason: `One or more candidate pairs have fewer than ${MIN_COMPARABLE_FEATURE_GROUPS} comparable non-color structural feature groups; supply structural descriptors before evaluating divergence.`,
      disclaimer: DIVERGENCE_DISCLAIMER,
    };
  }

  const pairScores = candidatePairs.map((p) => /** @type {number} */ (p.score));
  const aggregateScore =
    Math.round((pairScores.reduce((acc, s) => acc + s, 0) / pairScores.length) * 10000) / 10000;
  const minPairScore = Math.min(...pairScores);
  const shallowPairs = candidatePairs.filter((p) => p.status === "SHALLOW_COLOR_CLONE");

  // Scope count check failure (e.g., greenfield standard with only 2 concepts, or tight without reason)
  if (!scopeExploration.valid) {
    return {
      status: "INCOMPLETE_COMPARISON",
      code: "INCOMPLETE_COMPARISON",
      scope: scopeExploration.scope,
      budgetMode: scopeExploration.budgetMode,
      threshold: effectiveThreshold,
      aggregateScore,
      minPairScore,
      candidateCount: list.length,
      candidatePairs,
      scopeExploration,
      reason: scopeExploration.reason,
      disclaimer: DIVERGENCE_DISCLAIMER,
    };
  }

  // Shallow clone check: aggregateScore < threshold or any pair below threshold
  if (aggregateScore < effectiveThreshold || shallowPairs.length > 0) {
    const shallowLabels = shallowPairs.map((p) => `${p.pair[0]} vs ${p.pair[1]} (${p.score})`).join(", ");
    return {
      status: "SHALLOW_COLOR_CLONE",
      code: "SHALLOW_COLOR_CLONE",
      scope: scopeExploration.scope,
      budgetMode: scopeExploration.budgetMode,
      threshold: effectiveThreshold,
      aggregateScore,
      minPairScore,
      candidateCount: list.length,
      candidatePairs,
      scopeExploration,
      reason:
        shallowPairs.length > 0
          ? `Non-color structural divergence fell below threshold ${effectiveThreshold} (aggregate: ${aggregateScore}; shallow pair(s): ${shallowLabels}). Concepts appear to vary primarily in palette or minor styling rather than structural composition.`
          : `Aggregate non-color structural divergence (${aggregateScore}) is below threshold ${effectiveThreshold}.`,
      disclaimer: DIVERGENCE_DISCLAIMER,
    };
  }

  return {
    status: "PASS",
    code: null,
    scope: scopeExploration.scope,
    budgetMode: scopeExploration.budgetMode,
    threshold: effectiveThreshold,
    aggregateScore,
    minPairScore,
    candidateCount: list.length,
    candidatePairs,
    scopeExploration,
    reason: `All ${candidatePairs.length} candidate pair(s) exceed the ${effectiveThreshold} non-color structural divergence threshold (aggregate: ${aggregateScore}, minimum pair: ${minPairScore}).`,
    disclaimer: DIVERGENCE_DISCLAIMER,
  };
}
