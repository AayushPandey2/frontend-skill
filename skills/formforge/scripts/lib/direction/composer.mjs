/**
 * Creative Direction Composer, Validator, and CLI Handler for Formforge v6.0.0-alpha.3.
 *
 * - Node.js >=18.18.0 ESM ONLY, zero third-party runtime dependencies.
 * - Structures, composes, validates, and resolves precedence across coding-agent supplied
 *   creative concepts, Brand Spine definitions, and 8 composable design dimensions.
 * - Never generates artistic concepts algorithmically.
 * - All writes enforce assertWritableProjectPath + writeJsonAtomic (never writes to SKILL_ROOT).
 */
import fs from "node:fs";
import path from "node:path";
import { ArgParseError, parseArgs } from "../core/args.mjs";
import { EXIT_CODES, buildEnvelope, buildErrorEnvelope, createTimer } from "../core/contract.mjs";
import { FormforgeError, badArgs } from "../core/errors.mjs";
import { readJson, writeJsonAtomic } from "../core/io.mjs";
import { assertWritableProjectPath, getRuntimePaths, resolveProjectRoot } from "../core/paths.mjs";
import { validateSchema } from "../core/schema.mjs";
import {
  NON_COLOR_DIVERGENCE_THRESHOLD,
  evaluateDivergence,
  evaluateScopeExploration,
} from "./diverger.mjs";

export const DIRECTION_MANIFEST_SCHEMA_VERSION = "1.0.0";

export const DESIGN_DIMENSIONS = Object.freeze({
  density: Object.freeze(["airy", "balanced", "dense"]),
  editorialCharacter: Object.freeze(["low", "medium", "high"]),
  immersion: Object.freeze(["functional", "atmospheric", "cinematic"]),
  expressiveness: Object.freeze(["restrained", "editorial", "experimental"]),
  operationalEfficiency: Object.freeze(["low", "standard", "mission-critical"]),
  geometryRegime: Object.freeze(["sharp", "crisp", "soft", "organic"]),
  mediaProminence: Object.freeze(["text-first", "balanced", "media-first"]),
  motionIntensity: Object.freeze(["tier-0", "tier-1", "tier-2", "tier-3"]),
});

export const DESIGN_DIMENSION_NAMES = Object.freeze(Object.keys(DESIGN_DIMENSIONS));

export const EXPLORATION_SCOPES = Object.freeze([
  "greenfield",
  "major-redesign",
  "section-redesign",
  "feature-addition",
  "incremental",
  "polish",
  "bugfix",
]);

export const BUDGET_MODES = Object.freeze(["standard", "tight"]);

export const REQUIRED_BRAND_SPINE_FIELDS = Object.freeze([
  "identity",
  "audience",
  "attributes",
  "creativeConcept",
  "visualPrinciples",
  "typography",
  "color",
  "geometry",
  "imagery",
  "motion",
]);

export const OPTIONAL_BRAND_SPINE_FIELDS = Object.freeze([
  "materiality",
  "spatialRhythm",
  "iconography",
  "interactionPersonality",
  "existingBrandConstraints",
  "userRestrictions",
]);

const DEFAULT_ROUTER_DIMENSIONS = Object.freeze({
  density: "balanced",
  editorialCharacter: "medium",
  immersion: "functional",
  expressiveness: "restrained",
  operationalEfficiency: "standard",
  geometryRegime: "crisp",
  mediaProminence: "balanced",
  motionIntensity: "tier-1",
});

/**
 * Compatibility mapping from alpha.2 router prior vocabularies (`assets/policy/routing.json`)
 * to canonical alpha.3 `DESIGN_DIMENSIONS` enum values.
 */
const ROUTER_DIMENSION_VALUE_MAP = Object.freeze({
  density: Object.freeze({
    compact: "dense",
  }),
  editorialCharacter: Object.freeze({
    utilitarian: "low",
    structured: "medium",
    editorial: "high",
    literary: "high",
  }),
  immersion: Object.freeze({
    low: "functional",
    moderate: "atmospheric",
    high: "atmospheric",
    "full-bleed": "cinematic",
  }),
  expressiveness: Object.freeze({
    measured: "editorial",
    expressive: "editorial",
    "avant-garde": "experimental",
  }),
  operationalEfficiency: Object.freeze({
    moderate: "standard",
    high: "mission-critical",
  }),
  geometryRegime: Object.freeze({}),
  mediaProminence: Object.freeze({
    minimal: "text-first",
    supporting: "balanced",
    prominent: "media-first",
    "hero-dominant": "media-first",
  }),
  motionIntensity: Object.freeze({
    none: "tier-0",
    subtle: "tier-1",
    moderate: "tier-2",
    choreographed: "tier-3",
  }),
});

/**
 * Normalize Layer 6 `routerDefaults` from `ff route` (`routing.json`) into canonical
 * alpha.3 `DESIGN_DIMENSIONS` values. Unknown or invalid values are left untouched so
 * downstream validation still surfaces them cleanly.
 *
 * @param {unknown} rawDefaults
 * @returns {Record<string, unknown>}
 */
const CANONICAL_DIMENSION_SET = new Set(Object.keys(DESIGN_DIMENSIONS));

export function normalizeRouterDimensionDefaults(rawDefaults) {
  if (!isPlainObject(rawDefaults)) return {};
  const normalized = {};
  for (const [dimName, rawVal] of Object.entries(rawDefaults)) {
    if (dimName === "nonBinding" || !CANONICAL_DIMENSION_SET.has(dimName)) {
      if (dimName === "nonBinding") continue;
    }
    const extracted = isPlainObject(rawVal) && typeof rawVal.value === "string" ? rawVal.value : rawVal;
    if (typeof extracted !== "string") {
      normalized[dimName] = extracted;
      continue;
    }
    const allowed = DESIGN_DIMENSIONS[dimName];
    if (allowed && allowed.includes(extracted)) {
      normalized[dimName] = extracted;
      continue;
    }
    const mapped = ROUTER_DIMENSION_VALUE_MAP[dimName]?.[extracted];
    normalized[dimName] = mapped ?? extracted;
  }
  return normalized;
}

const SCOPE_SET = new Set(EXPLORATION_SCOPES);
const BUDGET_SET = new Set(BUDGET_MODES);
const SECTION_ID_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/;
const HEX_COLOR_REGEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonEmptyValue(value) {
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (isPlainObject(value)) return Object.keys(value).length > 0;
  return false;
}

/**
 * Normalize a route path: strip trailing slash except for root "/".
 * Returns null if the route identity is invalid.
 * @param {string} rawRoute
 * @returns {string | null}
 */
function normalizeRouteIdentity(rawRoute) {
  if (typeof rawRoute !== "string") return null;
  if (rawRoute.length === 0 || !rawRoute.startsWith("/")) return null;
  if (/\s/.test(rawRoute) || rawRoute.includes("#") || rawRoute.includes("?")) return null;
  if (rawRoute.includes("//")) return null;
  if (rawRoute.length > 1 && rawRoute.endsWith("/")) {
    return rawRoute.replace(/\/+$/, "");
  }
  return rawRoute;
}

/**
 * Parse and normalize a section identity `<route>#<sectionId>`.
 * Returns null if invalid.
 * @param {string} rawSectionKey
 * @returns {{ routeKey: string, sectionId: string, normalized: string } | null}
 */
function parseSectionIdentity(rawSectionKey) {
  if (typeof rawSectionKey !== "string" || /\s/.test(rawSectionKey)) return null;
  const hashIdx = rawSectionKey.indexOf("#");
  if (hashIdx === -1 || rawSectionKey.indexOf("#", hashIdx + 1) !== -1) return null;

  const rawRoute = rawSectionKey.slice(0, hashIdx);
  const sectionId = rawSectionKey.slice(hashIdx + 1);
  const routeKey = normalizeRouteIdentity(rawRoute);
  if (!routeKey || !SECTION_ID_REGEX.test(sectionId)) return null;

  return {
    routeKey,
    sectionId,
    normalized: `${routeKey}#${sectionId}`,
  };
}

/**
 * Extract dimension map from a route/section override entry.
 * Supports either `{ dimensions: { ... } }` or direct dimension keys on the override object.
 * @param {unknown} entry
 * @returns {Record<string, unknown>}
 */
function extractOverrideDimensions(entry) {
  if (!isPlainObject(entry)) return {};
  if (isPlainObject(entry.dimensions)) {
    return entry.dimensions;
  }
  const out = {};
  const metaKeys = new Set([
    "register",
    "rationale",
    "dimensions",
    "accessibilityDimensions",
    "functionalDimensions",
    "notes",
  ]);
  for (const [k, v] of Object.entries(entry)) {
    if (!metaKeys.has(k)) {
      out[k] = v;
    }
  }
  return out;
}

/**
 * Detect whether the manifest explicitly prohibits motion.
 * @param {Record<string, unknown>} manifest
 * @returns {boolean}
 */
function hasMotionProhibition(manifest) {
  const uc = isPlainObject(manifest?.userConstraints) ? manifest.userConstraints : {};
  if (uc.prohibitMotion === true || uc.noMotion === true) return true;

  const checkList = [];
  if (Array.isArray(uc.nonNegotiables)) checkList.push(...uc.nonNegotiables);
  if (Array.isArray(uc.prohibitedPatterns)) checkList.push(...uc.prohibitedPatterns);
  if (isPlainObject(manifest?.brandSpine)) {
    const ur = manifest.brandSpine.userRestrictions;
    if (Array.isArray(ur)) checkList.push(...ur);
    else if (typeof ur === "string") checkList.push(ur);
  }

  return checkList.some(
    (item) =>
      typeof item === "string" &&
      /\b(?:no[-_\s]?motion|prohibit[-_\s]?motion|zero[-_\s]?motion|disable[-_\s]?motion)\b/i.test(item),
  );
}

/**
 * Normalize a hex color string to lowercase 6-digit hex when possible for comparison.
 * @param {unknown} val
 * @returns {string | null}
 */
function normalizeHexColor(val) {
  if (typeof val !== "string") return null;
  const trimmed = val.trim().toLowerCase();
  if (!HEX_COLOR_REGEX.test(trimmed)) return null;
  if (trimmed.length === 4) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
  }
  return trimmed;
}

/**
 * Validate a map of design dimensions, pushing structured errors for unknown names or invalid values.
 * @param {unknown} dimMap
 * @param {string} location
 * @param {Array<Record<string, unknown>>} errors
 * @param {{ requireAll?: boolean }} [opts]
 */
function validateDimensionMap(dimMap, location, errors, opts = {}) {
  if (!isPlainObject(dimMap)) {
    if (opts.requireAll) {
      errors.push({
        code: "INVALID_DIMENSIONS",
        severity: "ERROR",
        path: location,
        message: `${location} must be an object specifying all 8 design dimensions.`,
      });
    }
    return;
  }

  for (const [dimName, dimVal] of Object.entries(dimMap)) {
    if (!Object.prototype.hasOwnProperty.call(DESIGN_DIMENSIONS, dimName)) {
      errors.push({
        code: "UNKNOWN_DIMENSION",
        severity: "ERROR",
        path: `${location}.${dimName}`,
        dimension: dimName,
        received: dimVal,
        allowedDimensions: DESIGN_DIMENSION_NAMES,
        message: `Unknown design dimension "${dimName}" at ${location}. Allowed dimensions: ${DESIGN_DIMENSION_NAMES.join(", ")}.`,
      });
      continue;
    }

    const allowed = DESIGN_DIMENSIONS[dimName];
    if (typeof dimVal !== "string" || !allowed.includes(dimVal)) {
      errors.push({
        code: "INVALID_DIMENSION_VALUE",
        severity: "ERROR",
        path: `${location}.${dimName}`,
        dimension: dimName,
        received: dimVal,
        allowedValues: [...allowed],
        message: `Invalid value "${String(dimVal)}" for dimension "${dimName}" at ${location}. Allowed values: ${allowed.join(", ")}.`,
      });
    }
  }

  if (opts.requireAll) {
    for (const dimName of DESIGN_DIMENSION_NAMES) {
      if (!Object.prototype.hasOwnProperty.call(dimMap, dimName)) {
        errors.push({
          code: "MISSING_DIMENSION",
          severity: "ERROR",
          path: `${location}.${dimName}`,
          dimension: dimName,
          message: `Missing required base dimension "${dimName}" in ${location}.`,
        });
      }
    }
  }
}

/**
 * Resolve effective design dimensions for a base, route, or section surface
 * using the strict 6-level inheritance & precedence hierarchy:
 *   1. User requirements & non-negotiable constraints
 *   2. Required accessibility & functional constraints
 *   3. Section-level explicit overrides
 *   4. Route-level explicit overrides
 *   5. Base dimensions
 *   6. Router-generated non-binding defaults
 *
 * @param {Record<string, unknown>} manifest
 * @param {string | null} [surfaceKey]
 */
export function resolveEffectiveDimensions(manifest, surfaceKey = null) {
  const safeManifest = isPlainObject(manifest) ? manifest : {};
  let routeKey = null;
  let sectionKey = null;

  if (typeof surfaceKey === "string" && surfaceKey.trim().length > 0 && surfaceKey !== "base") {
    const trimmed = surfaceKey.trim();
    if (trimmed.includes("#")) {
      const parsed = parseSectionIdentity(trimmed);
      if (parsed) {
        routeKey = parsed.routeKey;
        sectionKey = parsed.normalized;
      } else {
        sectionKey = trimmed;
      }
    } else {
      routeKey = normalizeRouteIdentity(trimmed) || trimmed;
    }
  }

  // Locate matching route/section override entries (normalized-aware)
  const routeOverrides = isPlainObject(safeManifest.routeOverrides) ? safeManifest.routeOverrides : {};
  const sectionOverrides = isPlainObject(safeManifest.sectionOverrides) ? safeManifest.sectionOverrides : {};

  let routeEntry = null;
  if (routeKey) {
    for (const [k, v] of Object.entries(routeOverrides)) {
      if (k === routeKey || normalizeRouteIdentity(k) === routeKey) {
        routeEntry = v;
        break;
      }
    }
  }

  let sectionEntry = null;
  if (sectionKey) {
    for (const [k, v] of Object.entries(sectionOverrides)) {
      const parsed = parseSectionIdentity(k);
      if (k === sectionKey || (parsed && parsed.normalized === sectionKey)) {
        sectionEntry = v;
        break;
      }
    }
  }

  const routerDefaults = isPlainObject(safeManifest.routerDefaults) ? normalizeRouterDimensionDefaults(safeManifest.routerDefaults) : {};
  const baseDimensions = isPlainObject(safeManifest.baseDimensions) ? safeManifest.baseDimensions : {};
  const userConstraints = isPlainObject(safeManifest.userConstraints) ? safeManifest.userConstraints : {};
  const userRequiredDims = isPlainObject(userConstraints.requiredDimensions)
    ? { ...userConstraints.requiredDimensions }
    : {};

  if (hasMotionProhibition(safeManifest)) {
    userRequiredDims.motionIntensity = "tier-0";
  }

  const a11yGlobal = isPlainObject(userConstraints.accessibilityDimensions)
    ? userConstraints.accessibilityDimensions
    : {};
  const a11yRoute = isPlainObject(routeEntry?.accessibilityDimensions) ? routeEntry.accessibilityDimensions : {};
  const a11ySection = isPlainObject(sectionEntry?.accessibilityDimensions) ? sectionEntry.accessibilityDimensions : {};
  const a11yCombined = { ...a11yGlobal, ...a11yRoute, ...a11ySection };

  // Ordered lowest priority -> highest priority so later layers win while recording full provenance
  const layers = [
    { priority: 6, source: "router-default", surface: "default", values: { ...DEFAULT_ROUTER_DIMENSIONS, ...routerDefaults } },
    { priority: 5, source: "base-dimension", surface: "base", values: baseDimensions },
    { priority: 4, source: "route-override", surface: routeKey || null, values: routeEntry ? extractOverrideDimensions(routeEntry) : {} },
    { priority: 3, source: "section-override", surface: sectionKey || null, values: sectionEntry ? extractOverrideDimensions(sectionEntry) : {} },
    { priority: 2, source: "accessibility-functional", surface: sectionKey || routeKey || "global", values: a11yCombined },
    { priority: 1, source: "user-constraint", surface: "global", values: userRequiredDims },
  ];

  const effective = {};
  const provenance = {};

  for (const dimName of DESIGN_DIMENSION_NAMES) {
    const allowed = DESIGN_DIMENSIONS[dimName];
    let currentValue = DEFAULT_ROUTER_DIMENSIONS[dimName];
    let winningLayer = { priority: 6, source: "router-default", surface: "default" };
    const overriddenLayers = [];

    for (const layer of layers) {
      const candidateVal = layer.values?.[dimName];
      if (typeof candidateVal === "string" && allowed.includes(candidateVal)) {
        if (overriddenLayers.length > 0 || layer.priority < 6) {
          if (winningLayer.priority !== layer.priority) {
            overriddenLayers.push({
              value: currentValue,
              source: winningLayer.source,
              priority: winningLayer.priority,
              surface: winningLayer.surface,
            });
          }
        }
        currentValue = candidateVal;
        winningLayer = {
          priority: layer.priority,
          source: layer.source,
          surface: layer.surface,
        };
      }
    }

    effective[dimName] = currentValue;
    provenance[dimName] = {
      value: currentValue,
      source: winningLayer.source,
      priority: winningLayer.priority,
      surface: winningLayer.surface,
      overriddenLayers,
    };
  }

  return {
    surfaceKey: sectionKey || routeKey || "base",
    routeKey,
    sectionKey,
    effective,
    provenance,
  };
}

/**
 * Evaluate contextual coherence warnings (non-fatal) for a surface's effective dimensions.
 * @param {string} surfaceLabel
 * @param {Record<string, string>} effectiveDims
 * @param {{ register?: string | null, routeKey?: string | null }} context
 * @param {Array<Record<string, unknown>>} warnings
 */
function evaluateSurfaceCoherenceWarnings(surfaceLabel, effectiveDims, context, warnings) {
  // 1. mission-critical + tier-3 motion or experimental expressiveness
  if (
    effectiveDims.operationalEfficiency === "mission-critical" &&
    (effectiveDims.motionIntensity === "tier-3" || effectiveDims.expressiveness === "experimental")
  ) {
    warnings.push({
      code: "DIRECTION_COHERENCE_WARNING",
      severity: "WARNING",
      surface: surfaceLabel,
      rule: "mission-critical-restraint",
      message: `Surface "${surfaceLabel}" combines operationalEfficiency="mission-critical" with motionIntensity="${effectiveDims.motionIntensity}" and expressiveness="${effectiveDims.expressiveness}"; verify that visual flair does not impair task throughput or legibility.`,
    });
  }

  // 2. dense + media-first
  if (effectiveDims.density === "dense" && effectiveDims.mediaProminence === "media-first") {
    warnings.push({
      code: "DIRECTION_COHERENCE_WARNING",
      severity: "WARNING",
      surface: surfaceLabel,
      rule: "dense-media-tension",
      message: `Surface "${surfaceLabel}" combines density="dense" with mediaProminence="media-first"; ensure imagery has sufficient breathing room and clear visual hierarchy.`,
    });
  }

  // 3. documentation surface + cinematic immersion
  const isDocsSurface =
    context.register === "documentation" ||
    (typeof context.routeKey === "string" && /^\/docs(?:\/|$)/i.test(context.routeKey));

  if (isDocsSurface && effectiveDims.immersion === "cinematic") {
    warnings.push({
      code: "DIRECTION_COHERENCE_WARNING",
      severity: "WARNING",
      surface: surfaceLabel,
      rule: "documentation-cinematic-tension",
      message: `Documentation surface "${surfaceLabel}" sets immersion="cinematic"; documentation typically prioritizes functional scannability and rapid reference lookup.`,
    });
  }
}

/**
 * Validate a design direction manifest across schema, Brand Spine, dimensions, routes/sections,
 * concept exploration & divergence, objective conflicts, and contextual coherence warnings.
 *
 * @param {Record<string, unknown>} manifest
 * @param {{
 *   scope?: string,
 *   budgetMode?: string,
 *   checkDivergence?: boolean,
 *   divergenceThreshold?: number,
 * }} [options]
 */
export function validateDirection(manifest, options = {}) {
  /** @type {Array<Record<string, unknown>>} */
  const errors = [];
  /** @type {Array<Record<string, unknown>>} */
  const warnings = [];

  if (!isPlainObject(manifest)) {
    errors.push({
      code: "INVALID_MANIFEST",
      severity: "ERROR",
      path: "/",
      message: "Direction manifest must be a plain JSON object.",
    });
    return {
      valid: false,
      errors,
      warnings,
      scopeExploration: null,
      divergence: null,
      resolvedDimensions: {},
    };
  }

  const effectiveScope =
    typeof options.scope === "string" && options.scope.trim().length > 0
      ? options.scope.trim()
      : manifest.explorationScope;
  const effectiveBudget =
    typeof options.budgetMode === "string" && options.budgetMode.trim().length > 0
      ? options.budgetMode.trim()
      : (manifest.budgetMode ?? "standard");

  // 1. Validate scope & budgetMode
  if (typeof effectiveScope !== "string" || !SCOPE_SET.has(effectiveScope)) {
    errors.push({
      code: "INVALID_EXPLORATION_SCOPE",
      severity: "ERROR",
      path: "/explorationScope",
      received: effectiveScope,
      allowedValues: [...EXPLORATION_SCOPES],
      message: `Invalid explorationScope "${String(effectiveScope)}". Expected one of: ${EXPLORATION_SCOPES.join(", ")}.`,
    });
  }

  if (typeof effectiveBudget !== "string" || !BUDGET_SET.has(effectiveBudget)) {
    errors.push({
      code: "INVALID_BUDGET_MODE",
      severity: "ERROR",
      path: "/budgetMode",
      received: effectiveBudget,
      allowedValues: [...BUDGET_MODES],
      message: `Invalid budgetMode "${String(effectiveBudget)}". Expected "standard" or "tight".`,
    });
  }

  // 2. Validate Brand Spine completeness
  if (!isPlainObject(manifest.brandSpine)) {
    errors.push({
      code: "MISSING_BRAND_SPINE",
      severity: "ERROR",
      path: "/brandSpine",
      message: "Missing required brandSpine object.",
    });
  } else {
    for (const field of REQUIRED_BRAND_SPINE_FIELDS) {
      if (!Object.prototype.hasOwnProperty.call(manifest.brandSpine, field) || !isNonEmptyValue(manifest.brandSpine[field])) {
        errors.push({
          code: "MISSING_BRAND_SPINE_FIELD",
          severity: "ERROR",
          path: `/brandSpine/${field}`,
          field,
          message: `Missing or empty required Brand Spine field "${field}".`,
        });
      }
    }
  }

  // 3. Validate baseDimensions, routerDefaults, and userConstraints.requiredDimensions
  validateDimensionMap(manifest.baseDimensions, "baseDimensions", errors, { requireAll: true });
  const normalizedRouterDefaults = isPlainObject(manifest.routerDefaults)
    ? normalizeRouterDimensionDefaults(manifest.routerDefaults)
    : manifest.routerDefaults;
  if (manifest.routerDefaults !== undefined) {
    validateDimensionMap(normalizedRouterDefaults, "routerDefaults", errors, { requireAll: false });
  }
  if (isPlainObject(manifest.userConstraints?.requiredDimensions)) {
    validateDimensionMap(manifest.userConstraints.requiredDimensions, "userConstraints.requiredDimensions", errors, {
      requireAll: false,
    });
  }
  if (isPlainObject(manifest.userConstraints?.accessibilityDimensions)) {
    validateDimensionMap(
      manifest.userConstraints.accessibilityDimensions,
      "userConstraints.accessibilityDimensions",
      errors,
      { requireAll: false },
    );
  }

  // 4. Validate routeOverrides identities & dimensions
  const seenRoutes = new Map();
  const normalizedRouteKeys = [];
  if (manifest.routeOverrides !== undefined) {
    if (!isPlainObject(manifest.routeOverrides)) {
      errors.push({
        code: "INVALID_ROUTE_OVERRIDES",
        severity: "ERROR",
        path: "/routeOverrides",
        message: "routeOverrides must be a plain object keyed by route paths starting with '/'.",
      });
    } else {
      for (const [rawRoute, entry] of Object.entries(manifest.routeOverrides)) {
        const normalized = normalizeRouteIdentity(rawRoute);
        if (!normalized) {
          errors.push({
            code: "INVALID_ROUTE_IDENTITY",
            severity: "ERROR",
            path: `/routeOverrides/${rawRoute}`,
            route: rawRoute,
            message: `Invalid route identity "${rawRoute}". Routes must start with "/", contain no whitespace, no "#", and no duplicate slashes.`,
          });
          continue;
        }
        if (seenRoutes.has(normalized)) {
          errors.push({
            code: "DUPLICATE_ROUTE_OVERRIDE",
            severity: "ERROR",
            path: `/routeOverrides/${rawRoute}`,
            route: rawRoute,
            normalizedRoute: normalized,
            conflictsWith: seenRoutes.get(normalized),
            message: `Duplicate normalized route override "${rawRoute}" conflicts with "${seenRoutes.get(normalized)}".`,
          });
          continue;
        }
        seenRoutes.set(normalized, rawRoute);
        normalizedRouteKeys.push({ raw: rawRoute, normalized, entry });

        if (!isPlainObject(entry)) {
          errors.push({
            code: "INVALID_ROUTE_OVERRIDE_ENTRY",
            severity: "ERROR",
            path: `/routeOverrides/${rawRoute}`,
            message: `Route override entry for "${rawRoute}" must be an object.`,
          });
          continue;
        }
        validateDimensionMap(extractOverrideDimensions(entry), `routeOverrides[${rawRoute}]`, errors, {
          requireAll: false,
        });
        if (entry.accessibilityDimensions !== undefined) {
          validateDimensionMap(
            entry.accessibilityDimensions,
            `routeOverrides[${rawRoute}].accessibilityDimensions`,
            errors,
            { requireAll: false },
          );
        }
      }
    }
  }

  // 5. Validate sectionOverrides identities & dimensions
  const seenSections = new Map();
  const normalizedSectionKeys = [];
  if (manifest.sectionOverrides !== undefined) {
    if (!isPlainObject(manifest.sectionOverrides)) {
      errors.push({
        code: "INVALID_SECTION_OVERRIDES",
        severity: "ERROR",
        path: "/sectionOverrides",
        message: "sectionOverrides must be a plain object keyed by '<route>#<sectionId>'.",
      });
    } else {
      for (const [rawSection, entry] of Object.entries(manifest.sectionOverrides)) {
        const parsed = parseSectionIdentity(rawSection);
        if (!parsed) {
          errors.push({
            code: "INVALID_SECTION_IDENTITY",
            severity: "ERROR",
            path: `/sectionOverrides/${rawSection}`,
            section: rawSection,
            message: `Invalid section identity "${rawSection}". Sections must follow "<route>#<sectionId>" (e.g. "/#hero" or "/dashboard#transactions").`,
          });
          continue;
        }
        if (seenSections.has(parsed.normalized)) {
          errors.push({
            code: "DUPLICATE_SECTION_OVERRIDE",
            severity: "ERROR",
            path: `/sectionOverrides/${rawSection}`,
            section: rawSection,
            normalizedSection: parsed.normalized,
            conflictsWith: seenSections.get(parsed.normalized),
            message: `Duplicate normalized section override "${rawSection}" conflicts with "${seenSections.get(parsed.normalized)}".`,
          });
          continue;
        }
        seenSections.set(parsed.normalized, rawSection);
        normalizedSectionKeys.push({ raw: rawSection, parsed, entry });

        if (!isPlainObject(entry)) {
          errors.push({
            code: "INVALID_SECTION_OVERRIDE_ENTRY",
            severity: "ERROR",
            path: `/sectionOverrides/${rawSection}`,
            message: `Section override entry for "${rawSection}" must be an object.`,
          });
          continue;
        }
        validateDimensionMap(extractOverrideDimensions(entry), `sectionOverrides[${rawSection}]`, errors, {
          requireAll: false,
        });
        if (entry.accessibilityDimensions !== undefined) {
          validateDimensionMap(
            entry.accessibilityDimensions,
            `sectionOverrides[${rawSection}].accessibilityDimensions`,
            errors,
            { requireAll: false },
          );
        }
      }
    }
  }

  // 6. Objective conflict: explicit motion prohibition vs explicit motionIntensity > tier-0
  if (hasMotionProhibition(manifest)) {
    const checkMotionConflict = (dimMap, surfacePath) => {
      if (
        isPlainObject(dimMap) &&
        typeof dimMap.motionIntensity === "string" &&
        dimMap.motionIntensity !== "tier-0" &&
        DESIGN_DIMENSIONS.motionIntensity.includes(dimMap.motionIntensity)
      ) {
        errors.push({
          code: "MOTION_PROHIBITION_CONFLICT",
          severity: "ERROR",
          path: `${surfacePath}.motionIntensity`,
          received: dimMap.motionIntensity,
          message: `Objective conflict: ${surfacePath} sets motionIntensity="${dimMap.motionIntensity}", violating explicit user motion prohibition (must be "tier-0").`,
        });
      }
    };

    checkMotionConflict(manifest.baseDimensions, "baseDimensions");
    for (const r of normalizedRouteKeys) {
      checkMotionConflict(extractOverrideDimensions(r.entry), `routeOverrides[${r.raw}]`);
    }
    for (const s of normalizedSectionKeys) {
      checkMotionConflict(extractOverrideDimensions(s.entry), `sectionOverrides[${s.raw}]`);
    }
  }

  // 7. Objective conflict: protected existing brand color violation
  if (isPlainObject(manifest.brandSpine?.color)) {
    const colorSpec = manifest.brandSpine.color;
    const preserveExisting = colorSpec.preserveExisting === true;
    const redesignAuthorized =
      colorSpec.redesignAuthorized === true || manifest.userConstraints?.allowBrandRedesign === true;

    if (preserveExisting && !redesignAuthorized) {
      const existingColors = Array.isArray(colorSpec.existingBrandColors)
        ? colorSpec.existingBrandColors.map(normalizeHexColor).filter(Boolean)
        : [];
      const proposedPrimary = normalizeHexColor(colorSpec.primary);
      const proposedSecondary = normalizeHexColor(colorSpec.secondary);
      const proposedAccent = normalizeHexColor(colorSpec.accent);
      const proposedSet = new Set([proposedPrimary, proposedSecondary, proposedAccent].filter(Boolean));

      const explicitlyReplaces = colorSpec.replacesExisting === true;
      const dropsAllExisting =
        existingColors.length > 0 &&
        proposedPrimary !== null &&
        !existingColors.some((hex) => proposedSet.has(hex));

      if (explicitlyReplaces || dropsAllExisting) {
        errors.push({
          code: "PROTECTED_BRAND_COLOR_VIOLATION",
          severity: "ERROR",
          path: "/brandSpine/color",
          existingBrandColors: colorSpec.existingBrandColors || [],
          proposedPrimary: colorSpec.primary || null,
          message:
            "Objective conflict: brandSpine.color attempts to replace protected existing brand colors while preserveExisting=true without explicit redesign authorization.",
        });
      }
    }
  }

  // 8. Candidate concepts, selection, duplicate IDs, and rejection rationale
  const candidates = Array.isArray(manifest.candidateConcepts) ? manifest.candidateConcepts : [];
  const conceptIds = new Set();

  for (let i = 0; i < candidates.length; i += 1) {
    const c = candidates[i];
    if (!isPlainObject(c) || typeof c.id !== "string" || c.id.trim().length === 0) {
      errors.push({
        code: "INVALID_CONCEPT",
        severity: "ERROR",
        path: `/candidateConcepts/${i}`,
        message: `Candidate concept at index ${i} must be an object with a non-empty string id.`,
      });
      continue;
    }
    const cid = c.id.trim();
    if (conceptIds.has(cid)) {
      errors.push({
        code: "DUPLICATE_CONCEPT_ID",
        severity: "ERROR",
        path: `/candidateConcepts/${i}/id`,
        conceptId: cid,
        message: `Duplicate candidate concept id "${cid}".`,
      });
    } else {
      conceptIds.add(cid);
    }
  }

  const scopeExploration = evaluateScopeExploration({
    scope: effectiveScope,
    budgetMode: effectiveBudget,
    candidateCount: candidates.length,
    tightBudgetReason: manifest.tightBudgetReason ?? null,
  });

  if (!scopeExploration.valid && SCOPE_SET.has(effectiveScope) && BUDGET_SET.has(effectiveBudget)) {
    errors.push({
      code:
        scopeExploration.status === "TIGHT_BUDGET_REASON_REQUIRED"
          ? "TIGHT_BUDGET_REASON_REQUIRED"
          : "INSUFFICIENT_CONCEPT_EXPLORATION",
      severity: "ERROR",
      path: "/candidateConcepts",
      scope: effectiveScope,
      budgetMode: effectiveBudget,
      candidateCount: candidates.length,
      minRequired: scopeExploration.minRequired,
      message: scopeExploration.reason,
    });
  }

  const requiresSelectedConcept = !scopeExploration.bypassed || candidates.length > 0;
  const selectedId = typeof manifest.selectedConceptId === "string" ? manifest.selectedConceptId.trim() : "";

  if (requiresSelectedConcept) {
    if (!selectedId) {
      errors.push({
        code: "MISSING_SELECTED_CONCEPT",
        severity: "ERROR",
        path: "/selectedConceptId",
        message: "Missing required selectedConceptId matching one of candidateConcepts.",
      });
    } else if (!conceptIds.has(selectedId)) {
      errors.push({
        code: "INVALID_SELECTED_CONCEPT_ID",
        severity: "ERROR",
        path: "/selectedConceptId",
        selectedConceptId: selectedId,
        availableConceptIds: [...conceptIds],
        message: `selectedConceptId "${selectedId}" does not match any id in candidateConcepts.`,
      });
    }
  }

  // Rejection rationale required for non-selected concepts on greenfield / major-redesign
  if ((effectiveScope === "greenfield" || effectiveScope === "major-redesign") && candidates.length > 1) {
    const rejectedList = Array.isArray(manifest.rejectedDirections) ? manifest.rejectedDirections : [];
    const rejectedMap = new Map();
    for (const r of rejectedList) {
      if (isPlainObject(r) && typeof r.conceptId === "string" && r.conceptId.trim().length > 0) {
        const reason =
          (typeof r.reason === "string" && r.reason.trim()) ||
          (typeof r.rationale === "string" && r.rationale.trim()) ||
          "";
        rejectedMap.set(r.conceptId.trim(), reason);
      }
    }

    for (const cid of conceptIds) {
      if (cid === selectedId) continue;
      if (!rejectedMap.has(cid) || !rejectedMap.get(cid)) {
        errors.push({
          code: "MISSING_REJECTION_RATIONALE",
          severity: "ERROR",
          path: "/rejectedDirections",
          conceptId: cid,
          message: `Missing rejection rationale for non-selected concept "${cid}" on "${effectiveScope}" scope.`,
        });
      }
    }
  }

  // 9. Structural divergence evaluation (when enabled and applicable)
  let divergence = null;
  if (options.checkDivergence !== false && SCOPE_SET.has(effectiveScope) && BUDGET_SET.has(effectiveBudget)) {
    divergence = evaluateDivergence({
      candidates,
      scope: effectiveScope,
      budgetMode: effectiveBudget,
      threshold: options.divergenceThreshold ?? NON_COLOR_DIVERGENCE_THRESHOLD,
      tightBudgetReason: manifest.tightBudgetReason ?? null,
    });

    if (divergence.status === "SHALLOW_COLOR_CLONE") {
      errors.push({
        code: "SHALLOW_COLOR_CLONE",
        severity: "ERROR",
        path: "/candidateConcepts",
        aggregateScore: divergence.aggregateScore,
        threshold: divergence.threshold,
        message: divergence.reason,
      });
    } else if (divergence.status === "INCOMPLETE_COMPARISON" && scopeExploration.valid) {
      errors.push({
        code: "INCOMPLETE_COMPARISON",
        severity: "ERROR",
        path: "/candidateConcepts",
        message: divergence.reason,
      });
    }
  }

  // 10. Constrained JSON Schema validation (design-direction.schema.json)
  // Run when structural fields are present to ensure full schema alignment
  const manifestForSchema = isPlainObject(manifest.routerDefaults)
    ? { ...manifest, routerDefaults: normalizedRouterDefaults }
    : manifest;
  const schemaCheck = validateSchema("design-direction", manifestForSchema);
  if (!schemaCheck.valid) {
    for (const se of schemaCheck.errors) {
      // Avoid duplicating already-reported specific semantic errors on exact same path
      const alreadyReported = errors.some(
        (e) => e.path === se.instancePath || e.path === se.instancePath.replace(/^\//, "").replace(/\//g, "."),
      );
      if (!alreadyReported) {
        errors.push({
          code: "SCHEMA_VALIDATION_ERROR",
          severity: "ERROR",
          path: se.instancePath || "/",
          keyword: se.keyword,
          message: `Schema violation at ${se.instancePath || "/"}: ${se.message}`,
        });
      }
    }
  }

  // 11. Resolve effective dimensions & evaluate contextual coherence warnings (non-fatal)
  const resolvedDimensions = {};
  const baseResolved = resolveEffectiveDimensions(manifest, "base");
  resolvedDimensions.base = baseResolved;
  evaluateSurfaceCoherenceWarnings(
    "base",
    baseResolved.effective,
    {
      register: manifest.projectIdentity?.primaryRegister || null,
      routeKey: null,
    },
    warnings,
  );

  for (const r of normalizedRouteKeys) {
    const resolved = resolveEffectiveDimensions(manifest, r.normalized);
    resolvedDimensions[r.normalized] = resolved;
    evaluateSurfaceCoherenceWarnings(
      r.normalized,
      resolved.effective,
      {
        register: r.entry?.register || manifest.projectIdentity?.primaryRegister || null,
        routeKey: r.normalized,
      },
      warnings,
    );
  }

  for (const s of normalizedSectionKeys) {
    const resolved = resolveEffectiveDimensions(manifest, s.parsed.normalized);
    resolvedDimensions[s.parsed.normalized] = resolved;
    evaluateSurfaceCoherenceWarnings(
      s.parsed.normalized,
      resolved.effective,
      {
        register: s.entry?.register || manifest.projectIdentity?.primaryRegister || null,
        routeKey: s.parsed.routeKey,
      },
      warnings,
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    scopeExploration,
    divergence,
    resolvedDimensions,
  };
}

/**
 * Extract read-only provenance snapshot from an existing extractedDesign object
 * or project `.formforge/design-inventory.json` without modifying observed facts.
 * @param {Record<string, unknown> | null} extractedDesign
 * @param {string | null} projectDir
 */
function buildExistingDesignProvenance(extractedDesign, projectDir) {
  let sourceObj = isPlainObject(extractedDesign) ? extractedDesign : null;
  let sourceLabel = sourceObj ? "extractedDesign-input" : null;

  if (!sourceObj && typeof projectDir === "string" && projectDir.trim().length > 0) {
    try {
      const runtime = getRuntimePaths(projectDir);
      const candidates = [
        path.join(runtime.artifacts, "extracted-design.json"),
        path.join(runtime.root, "design-inventory.json"),
        path.join(runtime.root, "extracted-design.json"),
      ];
      for (const candidatePath of candidates) {
        if (fs.existsSync(candidatePath)) {
          const loaded = readJson(candidatePath);
          if (isPlainObject(loaded)) {
            sourceObj = loaded;
            sourceLabel = candidatePath;
            break;
          }
        }
      }
    } catch {
      // Non-fatal: provenance attachment is opportunistic when scanning projectDir
    }
  }

  if (!sourceObj) return null;

  const extractStringList = (arr) =>
    Array.isArray(arr)
      ? arr
          .map((item) =>
            typeof item === "string"
              ? item
              : isPlainObject(item) && typeof item.value === "string"
                ? item.value
                : null,
          )
          .filter((v) => typeof v === "string" && v.trim().length > 0)
      : [];

  const observedColors = Array.isArray(sourceObj.observedColors)
    ? extractStringList(sourceObj.observedColors)
    : Array.isArray(sourceObj.colors?.observedPalette)
      ? extractStringList(sourceObj.colors.observedPalette)
      : Array.isArray(sourceObj.colors)
        ? extractStringList(sourceObj.colors)
        : Array.isArray(sourceObj.palette)
          ? extractStringList(sourceObj.palette)
          : [];

  const observedFonts = Array.isArray(sourceObj.observedFonts)
    ? extractStringList(sourceObj.observedFonts)
    : Array.isArray(sourceObj.typography?.fontFamilies)
      ? extractStringList(sourceObj.typography.fontFamilies)
      : Array.isArray(sourceObj.fonts)
        ? extractStringList(sourceObj.fonts)
        : Array.isArray(sourceObj.typography?.families)
          ? extractStringList(sourceObj.typography.families)
          : [];

  return {
    source: sourceLabel || "extracted-design",
    extractedAt: typeof sourceObj.extractedAt === "string" ? sourceObj.extractedAt : new Date().toISOString(),
    projectRoot: typeof sourceObj.projectRoot === "string" ? sourceObj.projectRoot : (projectDir || ""),
    observedColors,
    observedFonts,
    preservedObservedFacts: true,
  };
}

/**
 * Compose, normalize, and validate a Formforge Design Direction manifest.
 * Optionally writes the validated manifest atomically to `<project>/.formforge/design-direction.json`.
 *
 * @param {Record<string, unknown>} input
 * @param {{
 *   projectDir?: string | null,
 *   extractedDesign?: Record<string, unknown> | null,
 *   scope?: string,
 *   budgetMode?: string,
 *   checkDivergence?: boolean,
 *   write?: boolean,
 *   outPath?: string | null,
 * }} [options]
 */
export function composeDirection(input, options = {}) {
  if (!isPlainObject(input)) {
    return {
      valid: false,
      manifest: null,
      errors: [
        {
          code: "INVALID_INPUT",
          severity: "ERROR",
          path: "/",
          message: "Direction composition input must be a plain JSON object.",
        },
      ],
      warnings: [],
      scopeExploration: null,
      divergence: null,
      resolvedDimensions: {},
      written: null,
    };
  }

  // Deep clone input to avoid mutating caller object or observed facts
  const manifest = JSON.parse(JSON.stringify(input));
  if (isPlainObject(manifest.routerDefaults)) {
    manifest.routerDefaults = normalizeRouterDimensionDefaults(manifest.routerDefaults);
  }

  if (!manifest.schemaVersion) {
    manifest.schemaVersion = DIRECTION_MANIFEST_SCHEMA_VERSION;
  }
  if (typeof options.scope === "string" && options.scope.trim().length > 0) {
    manifest.explorationScope = options.scope.trim();
  }
  if (typeof options.budgetMode === "string" && options.budgetMode.trim().length > 0) {
    manifest.budgetMode = options.budgetMode.trim();
  } else if (!manifest.budgetMode) {
    manifest.budgetMode = "standard";
  }

  if (manifest.tightBudgetReason === undefined) {
    manifest.tightBudgetReason = null;
  }
  if (!Array.isArray(manifest.candidateConcepts)) {
    manifest.candidateConcepts = [];
  }
  if (manifest.selectedConceptId === undefined) {
    manifest.selectedConceptId = null;
  }
  if (manifest.selectionRationale === undefined) {
    manifest.selectionRationale = null;
  }
  if (!Array.isArray(manifest.rejectedDirections)) {
    manifest.rejectedDirections = [];
  }
  if (!Array.isArray(manifest.selectedReferences)) {
    manifest.selectedReferences = [];
  }
  if (!Array.isArray(manifest.preservationConstraints)) {
    manifest.preservationConstraints = [];
  }
  if (!Array.isArray(manifest.verificationIntentions)) {
    manifest.verificationIntentions = [];
  }

  // Attach existing design provenance cleanly without overwriting existing observed facts
  if (!manifest.existingDesignProvenance) {
    const provenance = buildExistingDesignProvenance(
      options.extractedDesign ?? null,
      options.projectDir ?? null,
    );
    if (provenance) {
      manifest.existingDesignProvenance = provenance;
      if (
        isPlainObject(manifest.brandSpine?.color) &&
        manifest.brandSpine.color.preserveExisting === true &&
        (!Array.isArray(manifest.brandSpine.color.existingBrandColors) ||
          manifest.brandSpine.color.existingBrandColors.length === 0) &&
        provenance.observedColors.length > 0
      ) {
        manifest.brandSpine.color.existingBrandColors = [...provenance.observedColors];
      }
    } else {
      manifest.existingDesignProvenance = null;
    }
  }

  manifest.composedAt = new Date().toISOString();

  const validation = validateDirection(manifest, {
    scope: manifest.explorationScope,
    budgetMode: manifest.budgetMode,
    checkDivergence: options.checkDivergence,
  });

  if (validation.divergence) {
    manifest.divergenceSummary = {
      status: validation.divergence.status,
      code: validation.divergence.code,
      aggregateScore: validation.divergence.aggregateScore,
      threshold: validation.divergence.threshold,
      candidateCount: validation.divergence.candidateCount,
    };
  }

  let written = null;
  if (options.write === true && validation.valid) {
    const projectDir = resolveProjectRoot(options.projectDir ?? process.cwd());
    const runtimePaths = getRuntimePaths(projectDir);
    const targetPath = options.outPath
      ? path.resolve(projectDir, options.outPath)
      : path.join(runtimePaths.root, "design-direction.json");

    const safePath = assertWritableProjectPath(projectDir, targetPath);
    written = writeJsonAtomic(safePath, manifest, { projectDir });
  }

  return {
    valid: validation.valid,
    manifest,
    errors: validation.errors,
    warnings: validation.warnings,
    scopeExploration: validation.scopeExploration,
    divergence: validation.divergence,
    resolvedDimensions: validation.resolvedDimensions,
    written,
  };
}

function buildDirectionHelpData() {
  return {
    command: "direction",
    subcommands: ["compose", "validate", "diverge"],
    usage: [
      "ff direction compose --input <file> [--project <dir>] [--scope <scope>] [--budget <standard|tight>] [--out <file>] [--json]",
      "ff direction validate --input <file> [--project <dir>] [--scope <scope>] [--budget <standard|tight>] [--json]",
      "ff direction diverge --input <file> [--project <dir>] [--scope <scope>] [--budget <standard|tight>] [--json]",
    ],
    options: [
      "--input <file>",
      "--project <dir>",
      "--scope <greenfield|major-redesign|section-redesign|feature-addition|incremental|polish|bugfix>",
      "--budget <standard|tight>",
      "--out <file>",
      "--json",
      "--help",
    ],
  };
}

/**
 * CLI handler for `ff direction <compose|validate|diverge> [options]`.
 *
 * @param {string[]} argv
 * @param {{ stdout?: NodeJS.WritableStream, stderr?: NodeJS.WritableStream, jsonMode?: boolean }} [opts]
 * @returns {Promise<{ envelope: Record<string, unknown>, exitCode: number }>}
 */
export async function runDirectionCommand(argv = [], opts = {}) {
  const timer = createTimer();
  const tokens = Array.isArray(argv) ? argv : [];

  try {
    // Handle `ff direction --help` or `ff direction <subcommand> --help`
    if (tokens.includes("--help") || tokens.includes("-h")) {
      const envelope = await buildEnvelope({
        command: "direction",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        data: buildDirectionHelpData(),
      });
      return { envelope, exitCode: envelope.exitCode };
    }

    if (tokens.length === 0 || tokens[0].startsWith("-")) {
      throw badArgs(
        'Missing direction subcommand. Expected one of: "compose", "validate", "diverge".',
        { expected: ["compose", "validate", "diverge"], received: tokens[0] ?? null },
      );
    }

    const subcommand = tokens[0];
    if (!["compose", "validate", "diverge"].includes(subcommand)) {
      throw badArgs(
        `Unknown direction subcommand "${subcommand}". Expected one of: "compose", "validate", "diverge".`,
        { expected: ["compose", "validate", "diverge"], received: subcommand },
      );
    }

    const parsed = parseArgs(tokens.slice(1), {
      options: {
        input: { type: "string", required: true },
        project: { type: "string" },
        scope: { type: "enum", values: [...EXPLORATION_SCOPES] },
        budget: { type: "enum", values: [...BUDGET_MODES] },
        out: { type: "string" },
        json: { type: "boolean", default: true },
        help: { type: "boolean", default: false },
      },
      positionals: { min: 0, max: 0 },
    });

    const inputPath = path.resolve(String(parsed.options.input));
    const rawInput = readJson(inputPath);
    const projectDir = parsed.provided.has("project")
      ? resolveProjectRoot(String(parsed.options.project))
      : resolveProjectRoot(process.cwd());

    const scopeOverride = parsed.provided.has("scope") ? String(parsed.options.scope) : undefined;
    const budgetOverride = parsed.provided.has("budget") ? String(parsed.options.budget) : undefined;

    if (subcommand === "compose") {
      const result = composeDirection(/** @type {Record<string, unknown>} */ (rawInput), {
        projectDir,
        scope: scopeOverride,
        budgetMode: budgetOverride,
        write: true,
        outPath: parsed.provided.has("out") ? String(parsed.options.out) : null,
      });

      const warningStrings = result.warnings.map((w) => `[${w.code}] ${w.message}`);

      if (!result.valid) {
        const envelope = await buildEnvelope({
          command: "direction",
          ok: false,
          exitCode: EXIT_CODES.CHECK_FAILED,
          durationMs: timer.elapsedMs(),
          warnings: warningStrings,
          projectDir,
          data: {
            subcommand: "compose",
            status: "INVALID",
            valid: false,
            errorCount: result.errors.length,
            errors: result.errors,
            warningCount: result.warnings.length,
            warnings: result.warnings,
            written: null,
          },
        });
        return { envelope, exitCode: envelope.exitCode };
      }

      const envelope = await buildEnvelope({
        command: "direction",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        warnings: warningStrings,
        projectDir,
        data: {
          subcommand: "compose",
          status: "COMPOSED",
          valid: true,
          outputPath: result.written?.path ?? null,
          bytes: result.written?.bytes ?? 0,
          sha256: result.written?.sha256 ?? null,
          explorationScope: result.manifest?.explorationScope ?? null,
          budgetMode: result.manifest?.budgetMode ?? null,
          selectedConceptId: result.manifest?.selectedConceptId ?? null,
          divergenceStatus: result.divergence?.status ?? null,
          divergenceScore: result.divergence?.aggregateScore ?? null,
          warningCount: result.warnings.length,
          warnings: result.warnings,
        },
      });
      return { envelope, exitCode: envelope.exitCode };
    }

    if (subcommand === "validate") {
      // ZERO filesystem writes: keep data compact so buildEnvelope never offloads
      const result = validateDirection(/** @type {Record<string, unknown>} */ (rawInput), {
        scope: scopeOverride,
        budgetMode: budgetOverride,
      });

      const warningStrings = result.warnings.map((w) => `[${w.code}] ${w.message}`);
      const compactErrors = result.errors.slice(0, 20).map((e) => ({
        code: e.code,
        severity: e.severity,
        path: e.path,
        message: e.message,
      }));
      const compactWarnings = result.warnings.slice(0, 20).map((w) => ({
        code: w.code,
        severity: w.severity,
        surface: w.surface,
        rule: w.rule,
        message: w.message,
      }));

      const envelope = await buildEnvelope({
        command: "direction",
        ok: result.valid,
        exitCode: result.valid ? EXIT_CODES.OK : EXIT_CODES.CHECK_FAILED,
        durationMs: timer.elapsedMs(),
        warnings: warningStrings,
        projectDir,
        data: {
          subcommand: "validate",
          status: result.valid ? "VALID" : "INVALID",
          valid: result.valid,
          errorCount: result.errors.length,
          errors: compactErrors,
          warningCount: result.warnings.length,
          warnings: compactWarnings,
          divergenceStatus: result.divergence?.status ?? null,
          divergenceScore: result.divergence?.aggregateScore ?? null,
          surfacesResolved: Object.keys(result.resolvedDimensions),
        },
      });
      return { envelope, exitCode: envelope.exitCode };
    }

    // subcommand === "diverge"
    const obj = isPlainObject(rawInput) ? rawInput : {};
    const candidates = Array.isArray(obj.candidates)
      ? obj.candidates
      : Array.isArray(obj.candidateConcepts)
        ? obj.candidateConcepts
        : [];
    const scope = scopeOverride ?? (typeof obj.scope === "string" ? obj.scope : obj.explorationScope) ?? "greenfield";
    const budgetMode = budgetOverride ?? (typeof obj.budgetMode === "string" ? obj.budgetMode : "standard");
    const tightBudgetReason = typeof obj.tightBudgetReason === "string" ? obj.tightBudgetReason : null;
    const threshold = typeof obj.threshold === "number" ? obj.threshold : NON_COLOR_DIVERGENCE_THRESHOLD;

    const divergence = evaluateDivergence({
      candidates,
      scope,
      budgetMode,
      threshold,
      tightBudgetReason,
    });

    const passed = divergence.status === "PASS" || divergence.status === "BYPASSED";
    const compactPairs = divergence.candidatePairs.map((p) => ({
      pair: p.pair,
      comparedCount: p.comparedFeatureGroups.length,
      missingCount: p.missingFeatureGroups.length,
      score: p.score,
      status: p.status,
    }));

    const envelope = await buildEnvelope({
      command: "direction",
      ok: passed,
      exitCode: passed ? EXIT_CODES.OK : EXIT_CODES.CHECK_FAILED,
      durationMs: timer.elapsedMs(),
      projectDir,
      data: {
        subcommand: "diverge",
        status: divergence.status,
        code: divergence.code,
        scope: divergence.scope,
        budgetMode: divergence.budgetMode,
        threshold: divergence.threshold,
        aggregateScore: divergence.aggregateScore,
        minPairScore: divergence.minPairScore,
        candidateCount: divergence.candidateCount,
        candidatePairs: compactPairs,
        reason: divergence.reason,
        disclaimer: divergence.disclaimer,
      },
    });
    return { envelope, exitCode: envelope.exitCode };
  } catch (err) {
    if (err instanceof ArgParseError) {
      const envelope = buildErrorEnvelope({
        command: "direction",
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
        command: "direction",
        code: err.code,
        message: err.message,
        exitCode: err.exitCode,
        durationMs: timer.elapsedMs(),
        details: err.details,
      });
      return { envelope, exitCode: envelope.exitCode };
    }

    const envelope = buildErrorEnvelope({
      command: "direction",
      code: "INTERNAL_ERROR",
      message: err instanceof Error ? err.message : String(err),
      exitCode: EXIT_CODES.INTERNAL_ERROR,
      durationMs: timer.elapsedMs(),
    });
    return { envelope, exitCode: envelope.exitCode };
  }
}
