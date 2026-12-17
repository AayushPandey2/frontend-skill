/**
 * Asset license and source policy gate for Formforge v6.0.0-alpha.4.
 *
 * - Loads canonical 4-tier policy from assets/policy/license-policy.json and
 *   source metadata from assets/policy/source-registry.json.
 * - Enforces explicit Formforge policy blocks (undraw.co, hover.dev),
 *   Fontshare CONDITIONAL_FREE non-bundling rules, attribution requirements,
 *   LICENSE_UNVERIFIED fail-closed gating, and the 400 KB bundled font policy.
 * - Never invents SPDX identifiers and never claims legal advice.
 */
import fs from "node:fs";
import path from "node:path";
import { POLICY_ROOT } from "../core/paths.mjs";

export const CANONICAL_TIERS = Object.freeze([
  "PERMISSIVE_OSS",
  "CONDITIONAL_FREE",
  "ATTRIBUTION_REQUIRED",
  "BLOCKED",
]);

export const LICENSE_UNVERIFIED = "LICENSE_UNVERIFIED";

export const CANONICAL_ACTIVITIES = Object.freeze([
  "INSPIRATION",
  "CODE_REUSE",
  "CODE_MODIFY",
  "REDISTRIBUTE",
  "WEBSITE_ASSET",
  "FONT_REDISTRIBUTION",
  "BUNDLE_IN_FORMFORGE",
]);

const POLICY_DISCLAIMER =
  "Engineering policy classification for Formforge workflow gating only; this is not legal advice.";

let cachedLicensePolicy = null;
let cachedSourceRegistry = null;

/**
 * Load canonical license-policy.json from the skill policy directory.
 * @returns {Record<string, any>}
 */
export function loadLicensePolicy() {
  if (!cachedLicensePolicy) {
    const filePath = path.join(POLICY_ROOT, "license-policy.json");
    cachedLicensePolicy = JSON.parse(fs.readFileSync(filePath, "utf8"));
  }
  return cachedLicensePolicy;
}

/**
 * Load source-registry.json from the skill policy directory.
 * @returns {Record<string, any>}
 */
export function loadSourceRegistry() {
  if (!cachedSourceRegistry) {
    const filePath = path.join(POLICY_ROOT, "source-registry.json");
    cachedSourceRegistry = JSON.parse(fs.readFileSync(filePath, "utf8"));
  }
  return cachedSourceRegistry;
}

/**
 * Extract lowercase hostname from a URL string, returning null if invalid.
 * @param {string | null | undefined} rawUrl
 * @returns {string | null}
 */
function extractHostname(rawUrl) {
  if (typeof rawUrl !== "string" || rawUrl.trim().length === 0) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.hostname.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Check whether a hostname matches a domain entry (exact or subdomain).
 * @param {string | null} host
 * @param {string} domain
 * @returns {boolean}
 */
function hostMatchesDomain(host, domain) {
  if (!host || !domain) return false;
  const normalizedDomain = domain.toLowerCase();
  return host === normalizedDomain || host.endsWith(`.${normalizedDomain}`);
}

/**
 * Find any explicit source policy rule matching the asset's sourceId or URLs.
 * @param {Record<string, any>} asset
 * @param {Record<string, any>} policy
 */
function matchExplicitSourcePolicy(asset, policy) {
  const rules = Array.isArray(policy?.explicitSourcePolicies) ? policy.explicitSourcePolicies : [];
  const sourceId = typeof asset?.source?.sourceId === "string"
    ? asset.source.sourceId.trim().toLowerCase()
    : null;
  const hosts = [
    extractHostname(asset?.source?.sourceUrl),
    extractHostname(asset?.source?.assetUrl),
  ].filter(Boolean);

  for (const rule of rules) {
    const ruleIds = Array.isArray(rule.sourceIds) ? rule.sourceIds.map((s) => s.toLowerCase()) : [];
    const ruleDomains = Array.isArray(rule.domains) ? rule.domains.map((d) => d.toLowerCase()) : [];

    if (sourceId && ruleIds.includes(sourceId)) {
      return rule;
    }
    if (hosts.some((h) => ruleDomains.some((d) => hostMatchesDomain(h, d)))) {
      return rule;
    }
  }
  return null;
}

/**
 * Look up a source entry in source-registry.json by sourceId.
 * @param {string | null | undefined} sourceId
 * @param {Record<string, any>} registry
 */
function findRegistrySource(sourceId, registry) {
  if (typeof sourceId !== "string" || sourceId.trim().length === 0) return null;
  const target = sourceId.trim().toLowerCase();
  const sources = Array.isArray(registry?.sources) ? registry.sources : [];
  return sources.find((s) => typeof s.id === "string" && s.id.toLowerCase() === target) || null;
}

/**
 * Resolve a license identifier string to one of the 4 canonical tiers (or null if unrecognized).
 * Never invents or mutates the identifier.
 * @param {string | null | undefined} identifier
 * @param {Record<string, any>} policy
 * @returns {string | null}
 */
export function classifyLicenseIdentifier(identifier, policy = loadLicensePolicy()) {
  if (typeof identifier !== "string" || identifier.trim().length === 0) {
    return null;
  }
  const normalized = identifier.trim().toLowerCase();
  const tiers = policy?.tiers || {};
  for (const tierName of CANONICAL_TIERS) {
    const ids = tiers[tierName]?.identifiers;
    if (Array.isArray(ids) && ids.some((id) => id.toLowerCase() === normalized)) {
      return tierName;
    }
  }
  return null;
}

/**
 * Evaluate an asset's license and provenance against Formforge policy for a specific intended usage.
 *
 * @param {Record<string, any>} asset
 * @param {{
 *   intendedUsage?: string,
 *   policy?: Record<string, any>,
 *   registry?: Record<string, any>,
 * }} [options]
 */
export function evaluateAssetLicense(asset, options = {}) {
  const policy = options?.policy ?? loadLicensePolicy();
  const registry = options?.registry ?? loadSourceRegistry();

  const assetId = asset?.id ?? "unknown-asset";
  const category = asset?.category ?? "other";
  const sourceType = asset?.source?.type ?? "external";
  const sourceId = asset?.source?.sourceId ?? null;
  const license = asset?.license || {};
  const identifier = typeof license.identifier === "string" && license.identifier.trim().length > 0
    ? license.identifier.trim()
    : null;
  const status = typeof license.status === "string" ? license.status : "UNVERIFIED";
  const attributionText =
    typeof license.attributionText === "string" && license.attributionText.trim().length > 0
      ? license.attributionText.trim()
      : null;

  const intendedUsage =
    options?.intendedUsage ??
    license.intendedUsage ??
    (sourceType === "bundled" ? "BUNDLE_IN_FORMFORGE" : "WEBSITE_ASSET");

  if (!CANONICAL_ACTIVITIES.includes(intendedUsage)) {
    return {
      assetId,
      allowed: false,
      decision: "BLOCK",
      code: "INVALID_INTENDED_USAGE",
      tier: LICENSE_UNVERIFIED,
      intendedUsage,
      licenseIdentifier: identifier,
      attributionRequired: Boolean(license.attributionRequired),
      attributionSatisfied: false,
      sourceType,
      sourceId,
      reasons: [`Unrecognized intendedUsage "${intendedUsage}". Expected one of: ${CANONICAL_ACTIVITIES.join(", ")}.`],
      warnings: [],
      disclaimer: POLICY_DISCLAIMER,
    };
  }

  const registryEntry = findRegistrySource(sourceId, registry);
  const explicitRule = matchExplicitSourcePolicy(asset, policy);
  const warnings = [];
  const reasons = [];

  // 1. Explicit source policy rules (undraw.co, hover.dev, fontshare) take highest precedence
  if (explicitRule) {
    const isBlocked = Array.isArray(explicitRule.blockedActivities) &&
      explicitRule.blockedActivities.includes(intendedUsage);
    const isAllowed = Array.isArray(explicitRule.allowedActivities) &&
      explicitRule.allowedActivities.includes(intendedUsage);

    if (isBlocked || !isAllowed) {
      return {
        assetId,
        allowed: false,
        decision: "BLOCK",
        code: `POLICY_SOURCE_BLOCKED_${explicitRule.id.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`,
        tier: explicitRule.tier,
        intendedUsage,
        licenseIdentifier: identifier,
        attributionRequired: Boolean(license.attributionRequired),
        attributionSatisfied: Boolean(attributionText),
        sourceType,
        sourceId,
        policyRuleId: explicitRule.id,
        reasons: [explicitRule.reason],
        warnings,
        disclaimer: POLICY_DISCLAIMER,
      };
    }

    // Explicitly allowed activity under this source rule (e.g., Fontshare WEBSITE_ASSET or hover.dev INSPIRATION)
    const condWarning = explicitRule.tier === "CONDITIONAL_FREE"
      ? `${explicitRule.reason} Ensure runtime/link-only usage and do not redistribute.`
      : `${explicitRule.reason}`;
    warnings.push(condWarning);
    return {
      assetId,
      allowed: true,
      decision: explicitRule.tier === "CONDITIONAL_FREE" ? "ALLOW_CONDITIONAL" : "ALLOW",
      code: "POLICY_SOURCE_CONDITIONAL_ALLOW",
      tier: explicitRule.tier,
      intendedUsage,
      licenseIdentifier: identifier,
      attributionRequired: Boolean(license.attributionRequired),
      attributionSatisfied: !license.attributionRequired || Boolean(attributionText),
      sourceType,
      sourceId,
      policyRuleId: explicitRule.id,
      reasons: [`Allowed for ${intendedUsage} under explicit source policy "${explicitRule.id}".`],
      warnings,
      disclaimer: POLICY_DISCLAIMER,
    };
  }

  // 2. Handle non-external first-party sources cleanly (user-owned, agent-created, generated)
  if (sourceType === "user-owned" || sourceType === "agent-created" || sourceType === "generated") {
    if (status === "BLOCKED" || license.tier === "BLOCKED") {
      return {
        assetId,
        allowed: false,
        decision: "BLOCK",
        code: "LICENSE_STATUS_BLOCKED",
        tier: "BLOCKED",
        intendedUsage,
        licenseIdentifier: identifier,
        attributionRequired: Boolean(license.attributionRequired),
        attributionSatisfied: Boolean(attributionText),
        sourceType,
        sourceId,
        reasons: [`Asset "${assetId}" is explicitly marked BLOCKED.`],
        warnings,
        disclaimer: POLICY_DISCLAIMER,
      };
    }

    // Bundling inside Formforge always requires an explicit verified permissive license (or bundled font policy)
    if (intendedUsage === "BUNDLE_IN_FORMFORGE" || intendedUsage === "FONT_REDISTRIBUTION") {
      const resolvedTier = classifyLicenseIdentifier(identifier, policy) ||
        (CANONICAL_TIERS.includes(license.tier) ? license.tier : null);
      if (status !== "VERIFIED" || resolvedTier !== "PERMISSIVE_OSS") {
        return {
          assetId,
          allowed: false,
          decision: "BLOCK",
          code: "BUNDLE_REQUIRES_VERIFIED_PERMISSIVE_LICENSE",
          tier: resolvedTier || LICENSE_UNVERIFIED,
          intendedUsage,
          licenseIdentifier: identifier,
          attributionRequired: Boolean(license.attributionRequired),
          attributionSatisfied: Boolean(attributionText),
          sourceType,
          sourceId,
          reasons: [
            `Activity "${intendedUsage}" requires a VERIFIED PERMISSIVE_OSS license even for ${sourceType} assets.`,
          ],
          warnings,
          disclaimer: POLICY_DISCLAIMER,
        };
      }
    }

    // Generated assets with UNVERIFIED status cannot pass REDISTRIBUTE
    if (sourceType === "generated" && status === "UNVERIFIED" && intendedUsage === "REDISTRIBUTE") {
      return {
        assetId,
        allowed: false,
        decision: "BLOCK",
        code: "LICENSE_UNVERIFIED_BLOCKED",
        tier: LICENSE_UNVERIFIED,
        intendedUsage,
        licenseIdentifier: identifier,
        attributionRequired: Boolean(license.attributionRequired),
        attributionSatisfied: Boolean(attributionText),
        sourceType,
        sourceId,
        reasons: [
          `Generated asset "${assetId}" has UNVERIFIED license/terms and cannot be redistributed without verification.`,
        ],
        warnings,
        disclaimer: POLICY_DISCLAIMER,
      };
    }

    if (license.attributionRequired && intendedUsage !== "INSPIRATION" && !attributionText) {
      return {
        assetId,
        allowed: false,
        decision: "BLOCK",
        code: "ATTRIBUTION_TEXT_MISSING",
        tier: classifyLicenseIdentifier(identifier, policy) || "ATTRIBUTION_REQUIRED",
        intendedUsage,
        licenseIdentifier: identifier,
        attributionRequired: true,
        attributionSatisfied: false,
        sourceType,
        sourceId,
        reasons: [`Asset "${assetId}" requires attributionText because attributionRequired is true.`],
        warnings,
        disclaimer: POLICY_DISCLAIMER,
      };
    }

    if (sourceType === "generated" && status === "UNVERIFIED") {
      warnings.push("Generated asset provider terms are UNVERIFIED; confirm provider commercial usage terms.");
    }

    const tier = classifyLicenseIdentifier(identifier, policy) ||
      (CANONICAL_TIERS.includes(license.tier) ? license.tier : "PERMISSIVE_OSS");

    return {
      assetId,
      allowed: true,
      decision: "ALLOW",
      code: `FIRST_PARTY_${sourceType.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}_ALLOWED`,
      tier,
      intendedUsage,
      licenseIdentifier: identifier,
      attributionRequired: Boolean(license.attributionRequired),
      attributionSatisfied: !license.attributionRequired || Boolean(attributionText),
      sourceType,
      sourceId,
      reasons: [`Permitted for ${intendedUsage} as ${sourceType} asset.`],
      warnings,
      disclaimer: POLICY_DISCLAIMER,
    };
  }

  // 3. External or bundled assets: resolve tier honestly without inventing SPDX IDs
  let tier = null;
  if (status === "BLOCKED" || license.tier === "BLOCKED") {
    tier = "BLOCKED";
  } else if (status === "UNVERIFIED" || license.tier === LICENSE_UNVERIFIED) {
    tier = LICENSE_UNVERIFIED;
  } else {
    tier = classifyLicenseIdentifier(identifier, policy);
    if (!tier && CANONICAL_TIERS.includes(license.tier)) {
      tier = license.tier;
    }
    if (!tier) {
      tier = LICENSE_UNVERIFIED;
    }
  }

  // Cross-check source-registry restrictions (e.g., runtimeDiscoveryOnly / redistributable: false)
  if (
    registryEntry?.license?.redistributable === false &&
    (intendedUsage === "REDISTRIBUTE" ||
      intendedUsage === "BUNDLE_IN_FORMFORGE" ||
      intendedUsage === "FONT_REDISTRIBUTION")
  ) {
    return {
      assetId,
      allowed: false,
      decision: "BLOCK",
      code: "SOURCE_REGISTRY_NON_REDISTRIBUTABLE",
      tier: tier === "PERMISSIVE_OSS" ? "CONDITIONAL_FREE" : tier,
      intendedUsage,
      licenseIdentifier: identifier,
      attributionRequired: Boolean(license.attributionRequired || registryEntry.license.attributionRequired),
      attributionSatisfied: Boolean(attributionText),
      sourceType,
      sourceId,
      reasons: [
        `Source "${registryEntry.id}" is marked non-redistributable in source-registry.json (${registryEntry.license.policyNote || "runtime discovery only"}).`,
      ],
      warnings,
      disclaimer: POLICY_DISCLAIMER,
    };
  }

  // 4. Special check for bundled fonts: must be SIL OFL-1.1 / OFL-1.1 / Apache-2.0
  if (
    category === "font" &&
    (intendedUsage === "BUNDLE_IN_FORMFORGE" || sourceType === "bundled")
  ) {
    const allowedFontLicenses = (policy?.bundledFontPolicy?.allowedLicenses || [
      "SIL OFL-1.1",
      "OFL-1.1",
      "Apache-2.0",
    ]).map((l) => l.toLowerCase());
    if (!identifier || !allowedFontLicenses.includes(identifier.toLowerCase()) || status !== "VERIFIED") {
      return {
        assetId,
        allowed: false,
        decision: "BLOCK",
        code: "BUNDLED_FONT_LICENSE_DISALLOWED",
        tier,
        intendedUsage,
        licenseIdentifier: identifier,
        attributionRequired: Boolean(license.attributionRequired),
        attributionSatisfied: Boolean(attributionText),
        sourceType,
        sourceId,
        reasons: [
          `Bundled font "${assetId}" must carry a VERIFIED SIL OFL-1.1 (OFL-1.1) or Apache-2.0 license (received: ${identifier || "null"}, status: ${status}).`,
        ],
        warnings,
        disclaimer: POLICY_DISCLAIMER,
      };
    }
  }

  // 5. Evaluate canonical activity matrix
  const matrixRow = policy?.activityMatrix?.[tier] || policy?.activityMatrix?.[LICENSE_UNVERIFIED];
  const matrixDecision = matrixRow?.[intendedUsage] || "BLOCK";

  if (matrixDecision === "BLOCK") {
    const code =
      tier === LICENSE_UNVERIFIED
        ? "LICENSE_UNVERIFIED_BLOCKED"
        : tier === "BLOCKED"
          ? "LICENSE_TIER_BLOCKED"
          : `ACTIVITY_DISALLOWED_FOR_${tier}`;
    reasons.push(
      tier === LICENSE_UNVERIFIED
        ? `Asset "${assetId}" has unverified license status (${LICENSE_UNVERIFIED}) and cannot pass mandatory gate for "${intendedUsage}".`
        : `License tier "${tier}" (${identifier || "unspecified"}) does not permit "${intendedUsage}".`,
    );
    return {
      assetId,
      allowed: false,
      decision: "BLOCK",
      code,
      tier,
      intendedUsage,
      licenseIdentifier: identifier,
      attributionRequired: Boolean(license.attributionRequired || tier === "ATTRIBUTION_REQUIRED"),
      attributionSatisfied: Boolean(attributionText),
      sourceType,
      sourceId,
      reasons,
      warnings,
      disclaimer: POLICY_DISCLAIMER,
    };
  }

  // 6. Enforce attribution requirement when applicable
  const attributionRequired =
    Boolean(license.attributionRequired) ||
    tier === "ATTRIBUTION_REQUIRED" ||
    matrixDecision === "ALLOW_WITH_ATTRIBUTION";

  if (attributionRequired && intendedUsage !== "INSPIRATION" && !attributionText) {
    return {
      assetId,
      allowed: false,
      decision: "BLOCK",
      code: "ATTRIBUTION_TEXT_MISSING",
      tier,
      intendedUsage,
      licenseIdentifier: identifier,
      attributionRequired: true,
      attributionSatisfied: false,
      sourceType,
      sourceId,
      reasons: [
        `Asset "${assetId}" (${identifier || tier}) requires non-empty attributionText for "${intendedUsage}".`,
      ],
      warnings,
      disclaimer: POLICY_DISCLAIMER,
    };
  }

  if (matrixDecision === "ALLOW_CONDITIONAL") {
    warnings.push(
      `Conditional approval for "${intendedUsage}" under tier "${tier}"; verify runtime/attribution constraints and do not redistribute.`,
    );
  }

  return {
    assetId,
    allowed: true,
    decision: matrixDecision,
    code: matrixDecision === "ALLOW_WITH_ATTRIBUTION" ? "ALLOWED_WITH_ATTRIBUTION" : "ALLOWED",
    tier,
    intendedUsage,
    licenseIdentifier: identifier,
    attributionRequired,
    attributionSatisfied: !attributionRequired || Boolean(attributionText),
    sourceType,
    sourceId,
    reasons: [`License tier "${tier}" permits "${intendedUsage}".`],
    warnings,
    disclaimer: POLICY_DISCLAIMER,
  };
}

/**
 * Validate a set of bundled font entries against the canonical Formforge bundled font policy:
 * - Total actual size <= 400 KB (400,000 bytes, decimal KB = 1000 bytes)
 * - Allowed licenses: SIL OFL-1.1 / OFL-1.1 / Apache-2.0 only
 * - Format: woff2 only
 * - Zero Fontshare fonts
 * - redistributable flag must not be false
 *
 * @param {Array<Record<string, any>>} fontEntries
 * @param {Record<string, any>} [policy]
 */
export function validateFontBundlePolicy(fontEntries, policy = loadLicensePolicy()) {
  const fontPolicy = policy?.bundledFontPolicy || {
    unitConvention: "decimal-kb-1000-bytes",
    kbDivisor: 1000,
    maxTotalKb: 400,
    maxTotalBytes: 400000,
    allowedLicenses: ["SIL OFL-1.1", "OFL-1.1", "Apache-2.0"],
    allowedFormats: ["woff2"],
    disallowedSources: ["fontshare", "fontshare.com", "www.fontshare.com", "api.fontshare.com"],
    requireRedistributableFlag: true,
  };

  const entries = Array.isArray(fontEntries) ? fontEntries : [];
  const allowedLicensesLower = fontPolicy.allowedLicenses.map((l) => l.toLowerCase());
  const allowedFormatsLower = fontPolicy.allowedFormats.map((f) => f.toLowerCase());
  const disallowedSourcesLower = fontPolicy.disallowedSources.map((s) => s.toLowerCase());

  const violations = [];
  const warnings = [];
  const perFont = [];
  let totalBytes = 0;

  for (const entry of entries) {
    const id = entry?.id || entry?.file || entry?.family || "unknown-font";
    const bytes = typeof entry?.bytes === "number" && Number.isFinite(entry.bytes) && entry.bytes >= 0
      ? entry.bytes
      : null;
    const format = typeof entry?.format === "string" ? entry.format.trim().toLowerCase() : null;
    const licenseId =
      typeof entry?.license === "string"
        ? entry.license.trim()
        : typeof entry?.license?.identifier === "string"
          ? entry.license.identifier.trim()
          : null;
    const sourceId = typeof entry?.sourceId === "string"
      ? entry.sourceId.trim().toLowerCase()
      : typeof entry?.source?.sourceId === "string"
        ? entry.source.sourceId.trim().toLowerCase()
        : null;
    const sourceUrlHost = extractHostname(entry?.sourceUrl || entry?.source?.sourceUrl);
    const fontViolations = [];

    if (bytes === null) {
      fontViolations.push({
        code: "FONT_MISSING_BYTE_SIZE",
        message: `Bundled font "${id}" is missing a valid byte size.`,
      });
    } else {
      totalBytes += bytes;
    }

    if (!format || !allowedFormatsLower.includes(format)) {
      fontViolations.push({
        code: "FONT_DISALLOWED_FORMAT",
        message: `Bundled font "${id}" uses format "${format || "unknown"}" (allowed: ${fontPolicy.allowedFormats.join(", ")}).`,
      });
    }

    const isFontshare =
      (sourceId && disallowedSourcesLower.includes(sourceId)) ||
      (sourceUrlHost && disallowedSourcesLower.some((d) => hostMatchesDomain(sourceUrlHost, d))) ||
      (licenseId && licenseId.toLowerCase().includes("itf-free-font"));

    if (isFontshare) {
      fontViolations.push({
        code: "FONT_DISALLOWED_SOURCE_FONTSHARE",
        message: `Bundled font "${id}" originates from Fontshare (CONDITIONAL_FREE) and MUST NEVER be bundled in Formforge.`,
      });
    }

    if (!licenseId || !allowedLicensesLower.includes(licenseId.toLowerCase())) {
      fontViolations.push({
        code: "FONT_DISALLOWED_LICENSE",
        message: `Bundled font "${id}" license "${licenseId || "null"}" is not permitted for bundling (allowed: ${fontPolicy.allowedLicenses.join(", ")}).`,
      });
    }

    if (fontPolicy.requireRedistributableFlag && entry?.redistributable === false) {
      fontViolations.push({
        code: "FONT_NOT_REDISTRIBUTABLE",
        message: `Bundled font "${id}" is marked redistributable=false.`,
      });
    }

    violations.push(...fontViolations.map((v) => ({ fontId: id, ...v })));
    perFont.push({
      id,
      bytes,
      kb: bytes !== null ? Math.round((bytes / fontPolicy.kbDivisor) * 100) / 100 : null,
      format,
      license: licenseId,
      ok: fontViolations.length === 0,
      violations: fontViolations,
    });
  }

  const totalKb = Math.round((totalBytes / fontPolicy.kbDivisor) * 100) / 100;
  if (totalBytes > fontPolicy.maxTotalBytes) {
    violations.push({
      fontId: null,
      code: "FONT_BUNDLE_BUDGET_EXCEEDED",
      message: `Total bundled font size ${totalBytes} bytes (${totalKb} KB decimal) exceeds policy maximum ${fontPolicy.maxTotalBytes} bytes (${fontPolicy.maxTotalKb} KB decimal).`,
    });
  }

  return {
    ok: violations.length === 0,
    unitConvention: fontPolicy.unitConvention,
    kbDivisor: fontPolicy.kbDivisor,
    totalBytes,
    totalKb,
    maxTotalBytes: fontPolicy.maxTotalBytes,
    maxTotalKb: fontPolicy.maxTotalKb,
    fontCount: entries.length,
    violations,
    warnings,
    perFont,
    disclaimer: POLICY_DISCLAIMER,
  };
}
