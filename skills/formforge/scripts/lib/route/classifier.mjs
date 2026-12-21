/**
 * Declarative intent classifier and task router for Formforge v6.0.0-alpha.4.
 *
 * - Zero third-party runtime dependencies (Node.js >=18.18.0 built-ins + lib/core/* only).
 * - Zero import-time filesystem writes; loads declarative rules from assets/policy/routing.json.
 * - All contextPlan paths strictly validated against the 15 canonical reference paths.
 */
import fs from "node:fs";
import path from "node:path";
import { ArgParseError, parseArgs } from "../core/args.mjs";
import { EXIT_CODES, buildEnvelope, buildErrorEnvelope, createTimer } from "../core/contract.mjs";
import { FormforgeError, badArgs } from "../core/errors.mjs";
import { readJson } from "../core/io.mjs";
import { POLICY_ROOT, SKILL_ROOT, resolveProjectRoot } from "../core/paths.mjs";
import { inspectProject } from "./project-inspector.mjs";

export const ESTIMATION_METHOD = "documented-runtime-estimator";

export const CANONICAL_INTENTS = Object.freeze(["build", "redesign", "refine", "component", "audit"]);
export const CANONICAL_SCOPES = Object.freeze([
  "greenfield",
  "major-redesign",
  "section-redesign",
  "feature-addition",
  "incremental",
  "polish",
  "bugfix",
]);
export const CANONICAL_BUDGET_PROFILES = Object.freeze([
  "small-edit",
  "standard-site",
  "multi-page-app",
  "complex-redesign",
]);
export const CANONICAL_REGISTERS = Object.freeze([
  "persuasive-marketing",
  "operational-dense",
  "editorial-read",
  "expressive-showcase",
  "transactional-commerce",
]);
export const CANONICAL_DESIGN_DIMENSIONS = Object.freeze([
  "density",
  "editorialCharacter",
  "immersion",
  "expressiveness",
  "operationalEfficiency",
  "geometryRegime",
  "mediaProminence",
  "motionIntensity",
]);

let cachedPolicy = null;

/**
 * Load and cache declarative routing policy from assets/policy/routing.json.
 */
function loadRoutingPolicy() {
  if (!cachedPolicy) {
    const policyPath = path.join(POLICY_ROOT, "routing.json");
    cachedPolicy = readJson(policyPath);
  }
  return cachedPolicy;
}

/**
 * Documented conservative token estimator.
 * Formula: max(ceil(words * 1.35), ceil(utf8Bytes / 3.8))
 *
 * @param {string} text
 * @returns {{ estimatedTokens: number, method: string }}
 */
export function estimateTokens(text) {
  if (typeof text !== "string" || text.trim().length === 0) {
    return { estimatedTokens: 0, method: ESTIMATION_METHOD };
  }
  const trimmed = text.trim();
  const words = trimmed.split(/\s+/).filter(Boolean).length;
  const bytes = Buffer.byteLength(text, "utf8");
  const estimatedTokens = Math.max(Math.ceil(words * 1.35), Math.ceil(bytes / 3.8));
  return {
    estimatedTokens,
    method: ESTIMATION_METHOD,
  };
}

/**
 * Blank out matched character ranges from a string so negated clauses do not
 * award positive scores to the suppressed intent.
 *
 * @param {string} text
 * @param {Array<[number, number]>} ranges
 * @returns {string}
 */
function maskRanges(text, ranges) {
  if (!ranges || ranges.length === 0) return text;
  const chars = [...text];
  for (const [start, end] of ranges) {
    for (let i = Math.max(0, start); i < Math.min(chars.length, end); i += 1) {
      chars[i] = " ";
    }
  }
  return chars.join("");
}

/**
 * Check whether an explicit `/formforge <verb>` prefix was used.
 * @param {string} text
 * @param {Record<string, string>} slashVerbMap
 */
function parseSlashVerb(text, slashVerbMap) {
  const m = text.match(/^\/formforge\s+([a-z0-9-]+)(?:\s+([\s\S]*))?$/i);
  if (!m) return null;
  const verb = m[1].toLowerCase();
  const mapped = slashVerbMap[verb] || null;
  return {
    verb,
    mappedIntent: mapped,
    remainder: (m[2] || "").trim(),
  };
}

/**
 * Evaluate negation and preservation rules against the prompt text.
 * @param {string} text
 * @param {any[]} negationRules
 */
function evaluateNegations(text, negationRules) {
  const suppressedIntents = new Set();
  /** @type {Map<string, Array<[number, number]>>} */
  const suppressedRanges = new Map();
  /** @type {Map<string, number>} */
  const intentPenalties = new Map();
  /** @type {Map<string, number>} */
  const intentBoosts = new Map();
  /** @type {Array<{ id: string, constraint: string, matchedText: string, description: string }>} */
  const preservationConstraints = [];
  const seenConstraints = new Set();
  let forceReadOnly = false;

  for (const rule of negationRules) {
    const re = new RegExp(rule.pattern, "gi");
    let match;
    while ((match = re.exec(text)) !== null) {
      const start = match.index;
      const end = match.index + match[0].length;

      if (Array.isArray(rule.suppressIntents)) {
        for (const intentId of rule.suppressIntents) {
          suppressedIntents.add(intentId);
          if (!suppressedRanges.has(intentId)) suppressedRanges.set(intentId, []);
          suppressedRanges.get(intentId).push([start, end]);
          if (typeof rule.penalty === "number" && rule.penalty > 0) {
            intentPenalties.set(intentId, (intentPenalties.get(intentId) || 0) + rule.penalty);
          }
        }
      }

      if (rule.boostIntent && typeof rule.boostWeight === "number") {
        intentBoosts.set(rule.boostIntent, (intentBoosts.get(rule.boostIntent) || 0) + rule.boostWeight);
      }

      if (rule.forceReadOnly) {
        forceReadOnly = true;
      }

      if (rule.constraint && !seenConstraints.has(rule.constraint)) {
        seenConstraints.add(rule.constraint);
        preservationConstraints.push({
          id: rule.id,
          constraint: rule.constraint,
          matchedText: match[0].trim(),
          description: rule.description,
        });
      }
    }
  }

  return {
    suppressedIntents,
    suppressedRanges,
    intentPenalties,
    intentBoosts,
    preservationConstraints,
    forceReadOnly,
  };
}

/**
 * Evaluate secondary cross-cutting requirements from the prompt.
 * @param {string} text
 * @param {Array<{ id: string, pattern: string }>} rules
 * @returns {string[]}
 */
function evaluateSecondaryRequirements(text, rules) {
  const matched = [];
  for (const rule of rules) {
    const re = new RegExp(rule.pattern, "i");
    if (re.test(text)) {
      matched.push(rule.id);
    }
  }
  return matched;
}

/**
 * Evaluate 5 composable surface registers.
 * @param {string} text
 * @param {any} policy
 */
function evaluateRegisters(text, policy) {
  const scores = {};
  const ranked = [];

  for (const regId of CANONICAL_REGISTERS) {
    const regDef = policy.registers[regId];
    let score = 0;
    const matched = [];
    for (const sig of regDef.signals) {
      const re = new RegExp(sig.pattern, "gi");
      const hits = text.match(re);
      if (hits && hits.length > 0) {
        score += sig.weight + Math.min(hits.length - 1, 2) * 0.4;
        matched.push(hits[0]);
      }
    }
    const rounded = Math.round(score * 100) / 100;
    scores[regId] = rounded;
    ranked.push({ id: regId, score: rounded, matched });
  }

  ranked.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));

  const primaryThreshold = policy.thresholds.registerPrimaryThreshold ?? 1.2;
  const secondaryThreshold = policy.thresholds.registerSecondaryThreshold ?? 1.5;

  const primary = ranked[0].score >= primaryThreshold ? ranked[0].id : null;
  const secondary = ranked
    .slice(1)
    .filter((r) => r.score >= secondaryThreshold)
    .map((r) => r.id);

  return {
    primary,
    secondary,
    composable: true,
    scores,
  };
}

/**
 * Evaluate 8 non-binding design dimensions from task semantics.
 * @param {string} text
 * @param {any} policy
 */
function evaluateDesignDimensions(text, policy) {
  const dimensions = {};

  for (const dimName of CANONICAL_DESIGN_DIMENSIONS) {
    const def = policy.designDimensions[dimName];
    const valueScores = new Map();
    const valueMatches = new Map();

    for (const rule of def.rules) {
      const re = new RegExp(rule.pattern, "gi");
      const hits = text.match(re);
      if (hits && hits.length > 0) {
        valueScores.set(rule.value, (valueScores.get(rule.value) || 0) + rule.weight);
        if (!valueMatches.has(rule.value)) valueMatches.set(rule.value, []);
        valueMatches.get(rule.value).push(hits[0]);
      }
    }

    let bestValue = def.default;
    let bestScore = 0;
    for (const [val, sc] of valueScores.entries()) {
      if (sc > bestScore) {
        bestScore = sc;
        bestValue = val;
      }
    }

    dimensions[dimName] = {
      value: bestValue,
      allowedValues: [...def.allowedValues],
      binding: false,
      matchedSignals: valueMatches.get(bestValue) || [],
    };
  }

  return {
    nonBinding: true,
    ...dimensions,
  };
}

/**
 * Select the most appropriate exploration scope among the 7 canonical scopes.
 * @param {string} text
 * @param {string} primaryIntent
 * @param {any} policy
 * @param {any} projectInspection
 * @param {Map<string, Array<[number, number]>>} suppressedRanges
 */
function selectScope(text, primaryIntent, policy, projectInspection, suppressedRanges) {
  // Mask negated redesign clauses when scoring redesign scopes
  const redesignMaskedText = maskRanges(text, suppressedRanges.get("redesign") || []);
  const scores = {};
  const matchedSignals = {};

  for (const scopeId of CANONICAL_SCOPES) {
    const sigList = policy.scopeSignals[scopeId] || [];
    const evalText = scopeId === "major-redesign" || scopeId === "section-redesign" ? redesignMaskedText : text;
    let score = 0;
    const hits = [];
    for (const sig of sigList) {
      const re = new RegExp(sig.pattern, "i");
      const m = evalText.match(re);
      if (m) {
        score += sig.weight;
        hits.push(m[0]);
      }
    }
    scores[scopeId] = Math.round(score * 100) / 100;
    matchedSignals[scopeId] = hits;
  }

  const hasExistingProject = Boolean(
    projectInspection &&
      projectInspection.exists &&
      projectInspection.inspectionCoverage &&
      projectInspection.inspectionCoverage.filesScanned > 0,
  );

  let chosen = policy.intents[primaryIntent].defaultScope;

  if (primaryIntent === "build") {
    if (scores["feature-addition"] > scores.greenfield && hasExistingProject && scores.greenfield === 0) {
      chosen = "feature-addition";
    } else {
      chosen = "greenfield";
    }
  } else if (primaryIntent === "redesign") {
    if (scores["section-redesign"] > scores["major-redesign"]) {
      chosen = "section-redesign";
    } else {
      chosen = "major-redesign";
    }
  } else if (primaryIntent === "component") {
    chosen = "feature-addition";
  } else if (primaryIntent === "audit") {
    chosen = scores.bugfix >= 4.5 ? "bugfix" : "incremental";
  } else if (primaryIntent === "refine") {
    const refineCandidates = ["bugfix", "polish", "feature-addition", "incremental"];
    let bestScope = "incremental";
    let bestScore = -1;
    for (const sc of refineCandidates) {
      if (scores[sc] > bestScore) {
        bestScore = scores[sc];
        bestScope = sc;
      }
    }
    chosen = bestScore > 0 ? bestScope : "polish";
  }

  const scopeDef = policy.scopes[chosen];
  return {
    id: scopeDef.id,
    description: scopeDef.description,
    recommendedExploration: scopeDef.recommendedExploration,
    matchedSignals: matchedSignals[chosen] || [],
  };
}

/**
 * Select the most appropriate budget profile among the 4 canonical profiles.
 * @param {string} text
 * @param {string} primaryIntent
 * @param {string} scopeId
 * @param {boolean} readOnly
 * @param {any} policy
 * @param {any} projectInspection
 */
function selectBudgetProfile(text, primaryIntent, scopeId, readOnly, policy, projectInspection) {
  const isMultiPage = (policy.multiPageSignals || []).some((pat) => new RegExp(pat, "i").test(text));
  const isMonorepo = Boolean(projectInspection && projectInspection.workspace && projectInspection.workspace.isMonorepo);

  let profileId = "standard-site";

  if (readOnly || primaryIntent === "audit" || scopeId === "bugfix" || scopeId === "polish") {
    profileId = "small-edit";
  } else if (scopeId === "major-redesign") {
    profileId = "complex-redesign";
  } else if (primaryIntent === "component") {
    profileId = isMultiPage ? "multi-page-app" : "small-edit";
  } else if (scopeId === "greenfield") {
    profileId = isMultiPage ? "multi-page-app" : "standard-site";
  } else if (scopeId === "section-redesign" || scopeId === "feature-addition" || scopeId === "incremental") {
    if (isMonorepo && primaryIntent === "redesign") {
      profileId = "complex-redesign";
    } else if (isMultiPage && primaryIntent === "build") {
      profileId = "multi-page-app";
    } else {
      profileId = "standard-site";
    }
  }

  return { ...policy.budgetProfiles[profileId] };
}

/**
 * Compute estimated tokens for a canonical reference guide path.
 * Uses actual file content on disk if present; otherwise uses documented fallback estimate.
 * @param {string} refPath
 * @param {any} policy
 * @returns {number}
 */
function estimateGuideTokens(refPath, policy) {
  const fullPath = path.join(SKILL_ROOT, refPath);
  try {
    if (fs.existsSync(fullPath)) {
      const content = fs.readFileSync(fullPath, "utf8");
      return estimateTokens(content).estimatedTokens;
    }
  } catch {
    // Fall through to documented fallback estimate
  }
  return policy.fallbackTokensPerGuide[refPath] ?? 520;
}

/**
 * Build a minimum-sufficient contextPlan strictly restricted to the 15 canonical paths.
 *
 * @param {{
 *   primaryIntent: string,
 *   secondaryIntents: string[],
 *   confident: boolean,
 *   scopeId: string,
 *   registers: { primary: string | null, secondary: string[] },
 *   secondaryRequirements: string[],
 *   designDimensions: any,
 *   policy: any,
 * }} params
 */
function buildContextPlan({
  primaryIntent,
  secondaryIntents,
  confident,
  scopeId,
  registers,
  secondaryRequirements,
  designDimensions,
  policy,
}) {
  const canonicalSet = new Set(policy.canonicalReferences);
  const assertCanonical = (refPath) => {
    if (!canonicalSet.has(refPath)) {
      throw new FormforgeError(
        `Non-canonical reference path generated in contextPlan: ${refPath}`,
        "NON_CANONICAL_REFERENCE",
        EXIT_CODES.INTERNAL_ERROR,
        { refPath },
      );
    }
    return refPath;
  };

  /** @type {string[]} */
  const initialReads = [];
  const initialSet = new Set();
  const addInitial = (refPath) => {
    assertCanonical(refPath);
    if (!initialSet.has(refPath)) {
      initialSet.add(refPath);
      initialReads.push(refPath);
    }
  };

  /** @type {Array<{ path: string, trigger: string }>} */
  const conditionalReads = [];
  const conditionalSet = new Set();
  const addConditional = (refPath, trigger) => {
    assertCanonical(refPath);
    if (!initialSet.has(refPath) && !conditionalSet.has(refPath)) {
      conditionalSet.add(refPath);
      conditionalReads.push({ path: refPath, trigger });
    }
  };

  // 1. Always include primary workflow guide
  addInitial(policy.intents[primaryIntent].workflowRef);

  // 2. If ambiguous, include INDEX.md so the agent can orient safely
  if (!confident) {
    addInitial("references/INDEX.md");
  }

  // 3. Primary surface register guide (skip for read-only audit or narrow bugfix to keep context minimal)
  if (registers.primary && primaryIntent !== "audit" && scopeId !== "bugfix") {
    addInitial(policy.registers[registers.primary].ref);
  } else if (registers.primary) {
    addConditional(
      policy.registers[registers.primary].ref,
      `Read if surface-specific conventions for ${registers.primary} affect findings or fixes.`,
    );
  }

  // Helper to enforce the <= 2,500 estimated token L2 initial-read budget (resolves ALPHA2-V1-003)
  const L2_MAX_TOKENS = 2500;
  const currentInitialTokens = () =>
    initialReads.reduce((sum, p) => sum + estimateGuideTokens(p, policy), 0);
  const addInitialWithinBudget = (refPath, fallbackTrigger) => {
    const projected = currentInitialTokens() + estimateGuideTokens(refPath, policy);
    if (projected <= L2_MAX_TOKENS) {
      addInitial(refPath);
    } else {
      addConditional(refPath, `${fallbackTrigger} (deferred to stay within ${L2_MAX_TOKENS}-token L2 budget)`);
    }
  };

  // 4. Craft guides — minimum-sufficient inclusion within the 2,500-token L2 budget
  const needsVisualSystem =
    primaryIntent === "build" ||
    primaryIntent === "redesign" ||
    scopeId === "polish" ||
    secondaryRequirements.includes("dark-mode");
  if (needsVisualSystem) {
    addInitialWithinBudget(
      "references/craft/visual-system.md",
      "Read if modifying color tokens, typography scale, spacing rhythm, or theme variables.",
    );
  } else {
    addConditional(
      "references/craft/visual-system.md",
      "Read if modifying color tokens, typography scale, spacing rhythm, or theme variables.",
    );
  }

  const needsEngineeringQuality =
    primaryIntent === "audit" ||
    primaryIntent === "component" ||
    scopeId === "bugfix" ||
    secondaryRequirements.includes("accessibility") ||
    secondaryRequirements.includes("responsive") ||
    secondaryRequirements.includes("performance") ||
    secondaryRequirements.includes("i18n");
  if (needsEngineeringQuality) {
    addInitialWithinBudget(
      "references/craft/engineering-quality.md",
      "Read before finalizing to verify accessibility (WCAG), responsive breakpoints, and performance.",
    );
  } else {
    addConditional(
      "references/craft/engineering-quality.md",
      "Read before finalizing to verify accessibility (WCAG), responsive breakpoints, and performance.",
    );
  }

  const needsMotion =
    secondaryRequirements.includes("motion") ||
    designDimensions.motionIntensity?.value === "choreographed";
  if (needsMotion) {
    addInitialWithinBudget(
      "references/craft/interaction-motion.md",
      "Read if adding or tuning animations, transitions, hover/focus states, or reduced-motion rules.",
    );
  } else {
    addConditional(
      "references/craft/interaction-motion.md",
      "Read if adding or tuning animations, transitions, hover/focus states, or reduced-motion rules.",
    );
  }

  // 5. Secondary surface registers -> conditionalReads
  for (const secReg of registers.secondary) {
    addConditional(
      policy.registers[secReg].ref,
      `Read when composing secondary surface register "${secReg}" alongside "${registers.primary || "base"}".`,
    );
  }

  // 6. Secondary workflow guides -> conditionalReads
  for (const secIntent of secondaryIntents) {
    const secRef = policy.intents[secIntent]?.workflowRef;
    if (secRef) {
      addConditional(secRef, `Read when executing secondary "${secIntent}" workflow requirements.`);
    }
  }

  // 7. Runtime guides -> conditionalReads
  addConditional(
    "references/runtime/runtime-contract.md",
    "Read when invoking ff CLI subcommands or writing artifacts under .formforge/.",
  );
  if (primaryIntent === "build" || primaryIntent === "redesign" || primaryIntent === "component") {
    addConditional(
      "references/runtime/builder-critic.md",
      "Read when running multi-pass build/redesign verification and critique loops.",
    );
  }

  let estimatedInitialTokens = 0;
  for (const refPath of initialReads) {
    estimatedInitialTokens += estimateGuideTokens(refPath, policy);
  }

  return {
    initialReads,
    conditionalReads,
    estimatedInitialTokens,
    estimationMethod: ESTIMATION_METHOD,
  };
}

/**
 * Classify a natural-language (or `/formforge <verb>`) user intent into a
 * structured IntentClassification with multi-intent, negation, scope, budget,
 * composable registers, 8 non-binding design dimensions, and contextPlan.
 *
 * @param {string} intent
 * @param {{ projectInspection?: any }} [opts]
 */
/**
 * Determine recommended Formforge v6.0.0-alpha.4 CLI commands for the routed intent and scope.
 * @param {{ primaryIntent: string, scopeId: string, readOnly: boolean }} params
 * @returns {string[]}
 */
function selectRecommendedCommands({ primaryIntent, scopeId, readOnly }) {
  if (readOnly || primaryIntent === "audit") {
    return ["ff doctor", "ff assets audit", "ff verify"];
  }
  if (scopeId === "bugfix") {
    return ["ff extract"];
  }
  if (primaryIntent === "build") {
    return ["ff discover search", "ff direction diverge", "ff direction compose", "ff tokens generate", "ff tokens verify", "ff assets audit", "ff verify"];
  }
  if (primaryIntent === "redesign") {
    return ["ff extract", "ff discover search", "ff direction diverge", "ff direction compose", "ff tokens generate", "ff tokens verify", "ff assets audit", "ff verify"];
  }
  if (primaryIntent === "component") {
    return ["ff extract", "ff discover search", "ff tokens verify", "ff verify"];
  }
  // refine (polish / incremental)
  return ["ff extract", "ff tokens verify", "ff verify"];
}

export function classifyIntent(intent, { projectInspection = null } = {}) {
  if (typeof intent !== "string" || intent.trim().length === 0) {
    throw badArgs("Intent must be a non-empty string", { received: intent });
  }

  const policy = loadRoutingPolicy();
  const rawIntent = intent.trim();

  // Check explicit /formforge <verb>
  const slash = parseSlashVerb(rawIntent, policy.slashVerbMap || {});
  if (slash && !slash.mappedIntent) {
    throw badArgs(`Unknown /formforge verb "${slash.verb}"`, {
      verb: slash.verb,
      supportedVerbs: Object.keys(policy.slashVerbMap || {}).sort(),
    });
  }

  const analysisText = slash && slash.remainder ? slash.remainder : rawIntent;

  // Step 1: Negation and preservation constraints
  const neg = evaluateNegations(analysisText, policy.negationRules || []);

  // Step 2: Weighted intent scoring
  const scores = {};
  const matchedSignals = {};
  for (const intentId of CANONICAL_INTENTS) {
    const intentDef = policy.intents[intentId];
    const evalText = maskRanges(analysisText, neg.suppressedRanges.get(intentId) || []);
    let score = 0;
    const hits = [];

    for (const sig of intentDef.signals) {
      const re = new RegExp(sig.pattern, "gi");
      const m = evalText.match(re);
      if (m && m.length > 0) {
        score += sig.weight + Math.min(m.length - 1, 2) * 0.5;
        hits.push(m[0]);
      }
    }

    // Apply explicit slash verb boost
    if (slash && slash.mappedIntent === intentId) {
      score += 6.0;
      hits.unshift(`/formforge ${slash.verb}`);
    }

    // Apply negation boosts/penalties
    if (neg.intentBoosts.has(intentId)) {
      score += neg.intentBoosts.get(intentId);
    }
    if (neg.intentPenalties.has(intentId)) {
      score = Math.max(0, score - neg.intentPenalties.get(intentId));
    }

    scores[intentId] = Math.round(score * 100) / 100;
    matchedSignals[intentId] = hits;
  }

  // Leading-clause primary action precedence for multi-clause prompts (e.g. "<Action A> and <Action B>")
  if (!slash && !neg.forceReadOnly) {
    const leadClause = analysisText.split(/\b(?:and\s+(?:then\s+)?|then\s+)\b/i)[0] || "";
    if (leadClause.length > 0 && leadClause.length < analysisText.length) {
      for (const intentId of CANONICAL_INTENTS) {
        if (neg.suppressedIntents.has(intentId)) continue;
        const evalLead = maskRanges(leadClause, neg.suppressedRanges.get(intentId) || []);
        const intentDef = policy.intents[intentId];
        const leadsHere = intentDef.signals.some(
          (sig) => (sig.kind === "verb" || sig.kind === "phrase") && new RegExp(sig.pattern, "i").test(evalLead),
        );
        if (leadsHere) {
          scores[intentId] = Math.round((scores[intentId] + 1.5) * 100) / 100;
        }
      }
    }
  }

  // Disambiguate component creation vs whole-site build:
  // When a prompt specifically asks to build/create a UI component without page/site/app nouns,
  // prevent generic "build a" / "create a" verbs from tying with `component`.
  const hasWholeSurfaceNoun = /\b(?:landing\s+page|website|web\s+app|webapp|application|storefront|portfolio|marketing\s+site|dashboard|homepage|blog|portal|from\s+scratch|multi[\\s-]page|full\s+site)\b/i.test(
    analysisText,
  );
  if (scores.component >= 4.0 && !hasWholeSurfaceNoun && !neg.suppressedIntents.has("component")) {
    scores.component = Math.round((scores.component + 2.5) * 100) / 100;
  }

  // Project-inspection contextual nudge (gentle, non-overriding)
  const hasExistingProject = Boolean(
    projectInspection &&
      projectInspection.exists &&
      projectInspection.inspectionCoverage &&
      projectInspection.inspectionCoverage.filesScanned > 0,
  );
  const isEmptyProject = Boolean(
    projectInspection &&
      projectInspection.exists &&
      projectInspection.inspectionCoverage &&
      projectInspection.inspectionCoverage.filesScanned === 0,
  );

  if (isEmptyProject && scores.build > 0 && !neg.suppressedIntents.has("build")) {
    scores.build = Math.round((scores.build + 0.6) * 100) / 100;
  } else if (hasExistingProject && scores.refine > 0 && !neg.suppressedIntents.has("refine")) {
    scores.refine = Math.round((scores.refine + 0.3) * 100) / 100;
  }

  // Rank non-suppressed intents first; suppressed intents only as fallback
  const ranked = CANONICAL_INTENTS.map((id) => ({
    intent: id,
    score: scores[id],
    suppressed: neg.suppressedIntents.has(id),
    matched: matchedSignals[id],
  })).sort((a, b) => {
    if (a.suppressed !== b.suppressed) return a.suppressed ? 1 : -1;
    if (b.score !== a.score) return b.score - a.score;
    return a.intent.localeCompare(b.intent);
  });

  // Read-only enforcement: if explicit read-only constraint detected, primary MUST be audit
  let primaryEntry = ranked[0];
  if (neg.forceReadOnly) {
    const auditEntry = ranked.find((r) => r.intent === "audit");
    if (auditEntry) {
      primaryEntry = auditEntry;
    }
  }

  const primaryIntent = primaryEntry.score > 0 || neg.forceReadOnly ? primaryEntry.intent : "audit";
  const readOnly = Boolean(neg.forceReadOnly || primaryIntent === "audit");

  // Secondary intents: non-suppressed, non-primary, above secondaryIntentThreshold
  const secondaryThreshold = policy.thresholds.secondaryIntentThreshold ?? 2.0;
  const secondaryIntents = ranked
    .filter((r) => r.intent !== primaryIntent && !r.suppressed && r.score >= secondaryThreshold)
    .filter((r) => {
      // Do not treat generic "build" verb as secondary when primary is "component" without whole-surface nouns
      if (primaryIntent === "component" && r.intent === "build" && !hasWholeSurfaceNoun) {
        return false;
      }
      return true;
    })
    .map((r) => r.intent);

  // Secondary requirements
  const secondaryRequirements = evaluateSecondaryRequirements(analysisText, policy.secondaryRequirements || []);
  if (readOnly && !secondaryRequirements.includes("read-only")) {
    secondaryRequirements.push("read-only");
  }

  // Step 3: Ambiguity detection
  const confidentThreshold = policy.thresholds.confidentThreshold ?? 2.4;
  const ambiguityMargin = policy.thresholds.ambiguityMargin ?? 0.75;
  const explicitHedging = /\b(?:should\s+(?:i|we)|not\s+sure\s+whether|either\s+.{1,40}\s+or|maybe\s+(?:redesign|rebuild|tweak|polish|audit)|or\s+just\s+(?:polish|tweak|fix|audit))\b/i.test(
    analysisText,
  );

  const nonSuppressedRanked = ranked.filter((r) => !r.suppressed);
  const topScore = primaryEntry.score;
  const runnerUp = nonSuppressedRanked.find((r) => r.intent !== primaryIntent) || { intent: null, score: 0 };
  const margin = topScore - runnerUp.score;

  const ambiguities = [];
  let confident = true;

  if (!slash && !neg.forceReadOnly) {
    if (topScore < confidentThreshold) {
      confident = false;
      ambiguities.push(
        "Intent signals are too weak or underspecified to determine whether to build, redesign, refine, or audit.",
      );
    }
    if (explicitHedging && runnerUp.score >= 1.5) {
      confident = false;
      ambiguities.push(
        `Prompt expresses uncertainty between "${primaryIntent}" and "${runnerUp.intent}".`,
      );
    } else if (
      topScore >= confidentThreshold &&
      runnerUp.score >= confidentThreshold &&
      margin < ambiguityMargin &&
      !(primaryIntent === "redesign" && runnerUp.intent === "audit") &&
      !(primaryIntent === "build" && runnerUp.intent === "component")
    ) {
      confident = false;
      ambiguities.push(
        `Competing intents "${primaryIntent}" (${topScore}) and "${runnerUp.intent}" (${runnerUp.score}) are within the ambiguity margin (${ambiguityMargin}).`,
      );
    }
  }

  // Monorepo ambiguity note when multiple candidate apps exist
  if (
    projectInspection &&
    projectInspection.workspace &&
    projectInspection.workspace.isMonorepo &&
    projectInspection.workspace.candidateApps.length > 1
  ) {
    const mentionsApp = projectInspection.workspace.candidateApps.some(
      (app) =>
        analysisText.toLowerCase().includes(app.name.toLowerCase()) ||
        analysisText.toLowerCase().includes(app.relativePath.toLowerCase()),
    );
    if (!mentionsApp) {
      ambiguities.push(
        `Monorepo contains multiple candidate apps (${projectInspection.workspace.candidateApps.map((a) => a.relativePath).join(", ")}); target app is not specified.`,
      );
    }
  }

  const candidates = nonSuppressedRanked
    .filter((r) => r.score > 0)
    .slice(0, 3)
    .map((r) => ({
      intent: r.intent,
      score: r.score,
      matchedSignals: r.matched,
    }));

  if (candidates.length === 0) {
    candidates.push(
      { intent: "audit", score: 0, matchedSignals: [] },
      { intent: "refine", score: 0, matchedSignals: [] },
    );
  }

  const safestRecommendation = confident
    ? null
    : {
        intent: "audit",
        scope: "incremental",
        readOnly: true,
        rationale:
          "Start with a read-only audit or clarify target scope before making potentially broad source modifications.",
      };

  const confidence = Math.min(
    1,
    Math.round(
      ((confident ? Math.min(topScore / 6, 1) : Math.min(topScore / 10, 0.49)) * 100),
    ) / 100,
  );

  // Step 4: Scope, budget, registers, design dimensions, context plan
  const scope = selectScope(analysisText, primaryIntent, policy, projectInspection, neg.suppressedRanges);
  const budgetProfile = selectBudgetProfile(
    analysisText,
    primaryIntent,
    scope.id,
    readOnly,
    policy,
    projectInspection,
  );
  const registers = evaluateRegisters(analysisText, policy);
  const designDimensions = evaluateDesignDimensions(analysisText, policy);
  const contextPlan = buildContextPlan({
    primaryIntent,
    secondaryIntents,
    confident,
    scopeId: scope.id,
    registers,
    secondaryRequirements,
    designDimensions,
    policy,
  });

  const recommendedCommands = selectRecommendedCommands({
    primaryIntent,
    scopeId: scope.id,
    readOnly,
  });

  return {
    schemaVersion: policy.schemaVersion,
    intent: rawIntent,
    explicitSlashVerb: slash ? slash.verb : null,
    primaryIntent,
    secondaryIntents,
    confident,
    confidence,
    readOnly,
    scores,
    suppressedIntents: [...neg.suppressedIntents].sort(),
    preservationConstraints: neg.preservationConstraints,
    secondaryRequirements,
    candidates,
    ambiguities,
    safestRecommendation,
    scope,
    budgetProfile,
    registers,
    designDimensions,
    contextPlan,
    recommendedCommands,
  };
}

/**
 * Inspect the target project (if not already provided) and route the task.
 *
 * @param {{ intent: string, projectDir?: string, projectInspection?: any }} [params]
 */
export function routeTask({ intent, projectDir = process.cwd(), projectInspection = null } = {}) {
  const inspection = projectInspection || inspectProject(projectDir);
  const classification = classifyIntent(intent, { projectInspection: inspection });
  const warnings = [...(inspection.warnings || [])];

  if (!classification.confident) {
    warnings.push("Routing confidence is below threshold; review candidates and ambiguities before mutating files.");
  }

  return {
    ...classification,
    projectInspection: inspection,
    warnings,
  };
}

/**
 * CLI handler for `ff route --intent "..." [--project <dir>] [--json]`.
 *
 * @param {string[]} argv
 * @returns {Promise<{ envelope: Record<string, unknown>, exitCode: number }>}
 */
export async function runRouteCommand(argv = []) {
  const timer = createTimer();

  try {
    const parsed = parseArgs(argv, {
      options: {
        intent: { type: "string", required: true },
        project: { type: "string" },
        json: { type: "boolean", default: true },
      },
      positionals: { min: 0, max: 0 },
    });

    const intent = String(parsed.options.intent || "").trim();
    if (!intent) {
      throw badArgs("Flag --intent must be a non-empty string", { flag: "--intent" });
    }

    const explicitProject = parsed.provided.has("project");
    const projectDir = explicitProject ? resolveProjectRoot(String(parsed.options.project)) : resolveProjectRoot(process.cwd());

    if (explicitProject) {
      let existsDir = false;
      try {
        existsDir = fs.statSync(projectDir).isDirectory();
      } catch {
        existsDir = false;
      }
      if (!existsDir) {
        throw badArgs(`Project directory does not exist: ${projectDir}`, {
          flag: "--project",
          projectDir,
        });
      }
    }

    const result = routeTask({ intent, projectDir });
    const envelope = await buildEnvelope({
      command: "route",
      ok: true,
      exitCode: EXIT_CODES.OK,
      durationMs: timer.elapsedMs(),
      data: result,
      warnings: result.warnings,
      projectDir,
      summaryProjector: (data) => ({
        summary: true,
        command: "route",
        primaryIntent: data.primaryIntent,
        secondaryIntents: data.secondaryIntents,
        confident: data.confident,
        readOnly: data.readOnly,
        scope: data.scope?.id || null,
        budgetProfile: data.budgetProfile?.id || null,
        primaryRegister: data.registers?.primary || null,
        initialReads: data.contextPlan?.initialReads || [],
        estimatedInitialTokens: data.contextPlan?.estimatedInitialTokens ?? 0,
        recommendedCommands: data.recommendedCommands || [],
      }),
    });

    return { envelope, exitCode: envelope.exitCode };
  } catch (err) {
    if (err instanceof ArgParseError) {
      const envelope = buildErrorEnvelope({
        command: "route",
        code: err.code,
        message: err.message,
        exitCode: EXIT_CODES.BAD_ARGS,
        durationMs: timer.elapsedMs(),
        details: err.details,
      });
      return { envelope, exitCode: envelope.exitCode };
    }

    if (err instanceof FormforgeError) {
      const envelope = buildErrorEnvelope({
        command: "route",
        code: err.code,
        message: err.message,
        exitCode: err.exitCode,
        durationMs: timer.elapsedMs(),
        details: err.details,
      });
      return { envelope, exitCode: envelope.exitCode };
    }

    const envelope = buildErrorEnvelope({
      command: "route",
      code: "INTERNAL_ERROR",
      message: err instanceof Error ? err.message : String(err),
      exitCode: EXIT_CODES.INTERNAL_ERROR,
      durationMs: timer.elapsedMs(),
    });
    return { envelope, exitCode: envelope.exitCode };
  }
}
