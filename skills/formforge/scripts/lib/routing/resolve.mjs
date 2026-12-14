import { getProfiles } from "../core/config.mjs";
import { badArgs } from "../core/errors.mjs";
import { loadValidatedRouting } from "./registry.mjs";
import { measureContextLoad } from "./context.mjs";

const INTENT_RULES = [
  { command: "improve", pattern: /\b(?:improve formforge|evolve skill|ablat|skill benchmark)\b/i },
  { command: "audit", pattern: /\b(?:audit|verify|critique|diagnose|check accessibility|inspect site)\b/i },
  { command: "research", pattern: /\b(?:research sources?|acquire reference|decompose reference)\b/i },
  { command: "system", pattern: /\b(?:extract tokens?|design system|export tokens?)\b/i },
  { command: "redesign", pattern: /\b(?:redesign|reskin|rebrand existing)\b/i },
  { command: "refine", pattern: /\b(?:refine|polish|elevate|bolder|quieter|colorize|typeset|shape|harden|animate|choreograph|distill|harmonize|differentiate|reconstruct|recompose|transplant|optimize)\b/i },
  { command: "studio", pattern: /\b(?:open studio|browse catalog|catalog list)\b/i },
  { command: "build", pattern: /\b(?:build|craft|create|design|init|onboard|landing|dashboard|store|portfolio|docs|app|site|website|page)\b/i },
];

export function classifyDomains(text) {
  const profiles = getProfiles();
  const hits = [];
  for (const [domain, spec] of Object.entries(profiles.domains)) {
    const matched = spec.keywords.some((kw) => new RegExp(kw, "i").test(text));
    if (matched) hits.push(domain);
  }
  return hits.length ? hits : ["general-service"];
}

export function resolveRoadmap(text, domains, routing) {
  let best = null;
  let bestScore = -1;
  for (const [id, rm] of Object.entries(routing.roadmaps)) {
    let score = 0;
    for (const kw of rm.keywords) {
      if (new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text)) {
        score += 2;
      }
    }
    const profiles = getProfiles();
    for (const d of domains) {
      if (profiles.domains[d]?.defaultArchetype === id) score += 1.5;
    }
    if (score > bestScore) {
      bestScore = score;
      best = id;
    }
  }
  const confident = bestScore >= 1.5;
  return {
    roadmap: best || "marketing",
    confidence: Math.min(1, Number((bestScore / 5).toFixed(2))),
    confident,
    ref: routing.roadmaps[best || "marketing"].ref,
    assumptionRecorded: confident ? null : "Defaulted ambiguous archetype to marketing; clarify if another surface type is intended.",
  };
}

/**
 * Resolve an explicit `/formforge <verb>` or natural-language intent into one canonical route.
 * @param {string} intentText
 * @param {{ project?: string, mode?: string }} [opts]
 */
export function resolveRoute(intentText, opts = {}) {
  const raw = String(intentText || "").trim();
  if (!raw) {
    throw badArgs("Empty intent text. Pass /formforge <command> or a brief description.");
  }

  const { routing, aliasToCommand } = loadValidatedRouting();
  let matchedCommand = null;
  let matchedAlias = null;
  let explicitVerb = false;
  let remainder = raw;

  const slashMatch = raw.match(/^\/formforge\s+([a-z0-9-]+)(?:\s+([\s\S]*))?$/i);
  if (slashMatch) {
    explicitVerb = true;
    const verb = slashMatch[1].toLowerCase();
    remainder = (slashMatch[2] || "").trim();
    if (!aliasToCommand.has(verb)) {
      throw badArgs(`Unknown /formforge command '${verb}'. Valid commands: ${[...aliasToCommand.keys()].sort().join(", ")}`, {
        unknownVerb: verb,
        validCommands: routing.commands.map((c) => c.id),
      });
    }
    matchedAlias = verb;
    matchedCommand = aliasToCommand.get(verb);
  } else {
    for (const rule of INTENT_RULES) {
      const m = raw.match(rule.pattern);
      if (m) {
        matchedCommand = routing.commands.find((c) => c.id === rule.command);
        matchedAlias = m[0].toLowerCase();
        break;
      }
    }
    if (!matchedCommand) {
      throw badArgs(`Unable to resolve intent deterministically from: "${raw}". Specify /formforge <verb>.`, {
        validCommands: routing.commands.map((c) => c.id),
      });
    }
  }

  const mode = opts.mode || (matchedAlias && matchedCommand.allowed_modes.includes(matchedAlias) ? matchedAlias : matchedCommand.allowed_modes[0]);
  const domains = classifyDomains(remainder || raw);
  const roadmapInfo =
    matchedCommand.roadmap_strategy === "none" || matchedCommand.roadmap_strategy === "skill-development-only" || matchedCommand.roadmap_strategy === "optional-context-only"
      ? { roadmap: null, confidence: 1, confident: true, ref: null, assumptionRecorded: null }
      : resolveRoadmap(remainder || raw, domains, routing);

  const loadRefs = [...matchedCommand.read_refs];
  if (roadmapInfo.ref) loadRefs.push(roadmapInfo.ref);

  const budget = matchedCommand.context_budget_tokens || routing.defaultContextBudgetTokens;
  const contextLoad = measureContextLoad(loadRefs, budget);

  return {
    schemaVersion: "5.0.0",
    explicitVerb,
    alias: matchedAlias,
    commandId: matchedCommand.id,
    workflow: matchedCommand.workflow,
    mode,
    domains,
    roadmap: roadmapInfo.roadmap,
    roadmapRef: roadmapInfo.ref,
    roadmapConfidence: roadmapInfo.confidence,
    assumptionRecorded: roadmapInfo.assumptionRecorded,
    readRefs: loadRefs,
    optionalRefs: matchedCommand.optional_refs,
    requiredArtifacts: matchedCommand.required_artifacts,
    allowedWrites: matchedCommand.allowed_writes,
    gateProfile: matchedCommand.gate_profile,
    contextLoad,
  };
}
