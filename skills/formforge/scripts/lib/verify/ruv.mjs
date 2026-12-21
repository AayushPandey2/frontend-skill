/**
 * RUV v3 (Reference Utilization & Verification) Layer A Engine for Formforge v6.0.0-alpha.5.
 *
 * - Layer A deterministic hygiene: inspects direction `selectedReferences[]`,
 *   visual manifest `assets[]`, `principle-record.mjs` records, external hotlink URLs,
 *   and blocked-license sources via `license-gate.mjs` & `source-registry.json`.
 * - Hard deterministic fails ONLY for missing provenance, prohibited external hotlinks,
 *   blocked-license sources, or confirmed `MECHANICALLY_COPIED` classification.
 * - Supports the 5 canonical classifications:
 *   `COLLECTED_ONLY`, `DECISION_INFLUENCED`, `MEANINGFULLY_ADAPTED`,
 *   `MECHANICALLY_COPIED`, `PRINCIPLE_IMPLEMENTED`.
 * - Calibrated similarity signals (`REVIEW_SIGNAL_SIMILARITY` with `status: "REVIEW_SIGNAL"`
 *   and `requiresMultimodalReview: true`) using `Delta-E_OK` (OKLab via `tokens/oklch.mjs`),
 *   `Delta-E_2000` (CIELAB), and `>= 8` consecutive verbatim word overlap.
 *   Never treats similarity thresholds alone as an automatic hard fail.
 * - Zero third-party dependencies; Node.js >=18.18.0 pure ESM.
 */
import fs from "node:fs";
import path from "node:path";
import { POLICY_ROOT } from "../core/paths.mjs";
import {
  linearRgbToOklab,
  oklchToOklab,
  parseColor,
  srgbToLinear,
} from "../tokens/oklch.mjs";
import {
  evaluateAssetLicense,
  loadLicensePolicy,
  loadSourceRegistry,
} from "../assets/license-gate.mjs";
import { validatePrincipleRecord } from "../discover/principle-record.mjs";

export const RUV_CLASSIFICATIONS = Object.freeze([
  "COLLECTED_ONLY",
  "DECISION_INFLUENCED",
  "MEANINGFULLY_ADAPTED",
  "MECHANICALLY_COPIED",
  "PRINCIPLE_IMPLEMENTED",
]);

const RUV_CLASSIFICATION_SET = new Set(RUV_CLASSIFICATIONS);

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]", "0.0.0.0"]);

const ALLOWED_RUNTIME_FONT_HOSTS = new Set([
  "fonts.googleapis.com",
  "fonts.gstatic.com",
  "api.fontshare.com",
  "cdn.fontshare.com",
]);

let cachedRuvPolicy = null;

/**
 * Load `ruvV3` configuration from `assets/policy/quality-gates.json`.
 */
export function loadRuvPolicy() {
  if (!cachedRuvPolicy) {
    const filePath = path.join(POLICY_ROOT, "quality-gates.json");
    const gates = JSON.parse(fs.readFileSync(filePath, "utf8"));
    const ruv = gates?.ruvV3 || {};
    const sim = ruv.similaritySignals || {};
    cachedRuvPolicy = {
      states: Array.isArray(ruv.states) ? [...ruv.states] : [...RUV_CLASSIFICATIONS],
      deltaEOkThreshold: typeof sim.deltaEOkThreshold === "number" ? sim.deltaEOkThreshold : 0.03,
      deltaE2000Threshold: typeof sim.deltaE2000Threshold === "number" ? sim.deltaE2000Threshold : 3.0,
      consecutiveVerbatimWordsThreshold:
        typeof sim.consecutiveVerbatimWordsThreshold === "number"
          ? sim.consecutiveVerbatimWordsThreshold
          : 8,
      signalCode: sim.signalCode || "REVIEW_SIGNAL_SIMILARITY",
      treatThresholdAloneAsHardFail: Boolean(sim.treatThresholdAloneAsHardFail),
    };
  }
  return cachedRuvPolicy;
}

function sanitizeViewport(viewport) {
  if (!viewport || typeof viewport !== "object") return null;
  const width = Number.isInteger(viewport.width) && viewport.width >= 1 ? viewport.width : null;
  const height = Number.isInteger(viewport.height) && viewport.height >= 1 ? viewport.height : null;
  if (!width || !height) return null;
  const out = { width, height };
  if (typeof viewport.deviceScaleFactor === "number" && Number.isFinite(viewport.deviceScaleFactor) && viewport.deviceScaleFactor >= 0.25) {
    out.deviceScaleFactor = viewport.deviceScaleFactor;
  }
  return out;
}

/**
 * Convert a CSS color string, `{ r, g, b }`, or `{ L, a, b }` OKLab object to OKLab `{ L, a, b }`.
 *
 * @param {string | { r: number, g: number, b: number } | { L: number, a: number, b: number }} color
 * @returns {{ L: number, a: number, b: number }}
 */
export function toOklab(color) {
  if (color && typeof color === "object") {
    if (
      typeof color.L === "number" &&
      typeof color.a === "number" &&
      typeof color.b === "number"
    ) {
      return { L: color.L, a: color.a, b: color.b };
    }
    if (
      typeof color.r === "number" &&
      typeof color.g === "number" &&
      typeof color.b === "number"
    ) {
      return linearRgbToOklab(srgbToLinear(color.r), srgbToLinear(color.g), srgbToLinear(color.b));
    }
  }

  const parsed = parseColor(color);
  if (parsed.format === "oklch") {
    return oklchToOklab(parsed.oklch.L, parsed.oklch.C, parsed.oklch.H);
  }
  return linearRgbToOklab(
    srgbToLinear(parsed.rgb.r),
    srgbToLinear(parsed.rgb.g),
    srgbToLinear(parsed.rgb.b),
  );
}

/**
 * Compute Euclidean perceptual distance in OKLab (`Delta-E_OK`).
 *
 * @param {string | { r: number, g: number, b: number } | { L: number, a: number, b: number }} colorA
 * @param {string | { r: number, g: number, b: number } | { L: number, a: number, b: number }} colorB
 * @returns {number}
 */
export function deltaEOk(colorA, colorB) {
  const labA = toOklab(colorA);
  const labB = toOklab(colorB);
  return Math.hypot(labA.L - labB.L, labA.a - labB.a, labA.b - labB.b);
}

/**
 * Convert an sRGB color (string or `{ r, g, b }`) to CIE L*a*b* (D65 / 2° standard observer).
 *
 * @param {string | { r: number, g: number, b: number }} color
 * @returns {{ L: number, a: number, b: number }}
 */
export function srgbToCielab(color) {
  let r, g, b;
  if (color && typeof color === "object" && typeof color.r === "number" && typeof color.g === "number" && typeof color.b === "number") {
    ({ r, g, b } = color);
  } else {
    const parsed = parseColor(color);
    ({ r, g, b } = parsed.rgb);
  }

  const rl = srgbToLinear(r);
  const gl = srgbToLinear(g);
  const bl = srgbToLinear(b);

  // IEC 61966-2-1 sRGB D65 -> CIE XYZ
  const X = 0.4124564 * rl + 0.3575761 * gl + 0.1804375 * bl;
  const Y = 0.2126729 * rl + 0.7151522 * gl + 0.0721750 * bl;
  const Z = 0.0193339 * rl + 0.1191920 * gl + 0.9503041 * bl;

  // D65 reference white
  const Xn = 0.95047;
  const Yn = 1.00000;
  const Zn = 1.08883;

  const EPSILON = 216 / 24389; // 0.008856451679035631
  const KAPPA = 24389 / 27;    // 903.2962962962963
  const f = (t) => (t > EPSILON ? Math.cbrt(t) : (KAPPA * t + 16) / 116);

  const fx = f(X / Xn);
  const fy = f(Y / Yn);
  const fz = f(Z / Zn);

  return {
    L: 116 * fy - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz),
  };
}

/**
 * Compute CIEDE2000 (`Delta-E_2000`, Sharma et al. 2005, kL=kC=kH=1) color difference.
 *
 * @param {string | { r: number, g: number, b: number }} colorA
 * @param {string | { r: number, g: number, b: number }} colorB
 * @returns {number}
 */
export function deltaE2000(colorA, colorB) {
  const lab1 =
    colorA && typeof colorA === "object" && colorA.space === "cielab"
      ? colorA
      : srgbToCielab(colorA);
  const lab2 =
    colorB && typeof colorB === "object" && colorB.space === "cielab"
      ? colorB
      : srgbToCielab(colorB);

  const deg2rad = (deg) => (deg * Math.PI) / 180;
  const rad2deg = (rad) => (rad * 180) / Math.PI;
  const pow25_7 = 6103515625; // 25 ** 7

  const C1 = Math.hypot(lab1.a, lab1.b);
  const C2 = Math.hypot(lab2.a, lab2.b);
  const Cbar = (C1 + C2) / 2;
  const Cbar7 = Cbar ** 7;
  const G = 0.5 * (1 - Math.sqrt(Cbar7 / (Cbar7 + pow25_7)));

  const a1p = (1 + G) * lab1.a;
  const a2p = (1 + G) * lab2.a;
  const C1p = Math.hypot(a1p, lab1.b);
  const C2p = Math.hypot(a2p, lab2.b);

  const h1p = lab1.b === 0 && a1p === 0 ? 0 : (rad2deg(Math.atan2(lab1.b, a1p)) + 360) % 360;
  const h2p = lab2.b === 0 && a2p === 0 ? 0 : (rad2deg(Math.atan2(lab2.b, a2p)) + 360) % 360;

  const dLp = lab2.L - lab1.L;
  const dCp = C2p - C1p;

  let dhp = 0;
  if (C1p * C2p !== 0) {
    const diff = h2p - h1p;
    if (Math.abs(diff) <= 180) dhp = diff;
    else if (diff > 180) dhp = diff - 360;
    else dhp = diff + 360;
  }

  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(deg2rad(dhp) / 2);

  const Lbarp = (lab1.L + lab2.L) / 2;
  const Cbarp = (C1p + C2p) / 2;

  let hbarp = h1p + h2p;
  if (C1p * C2p !== 0) {
    if (Math.abs(h1p - h2p) <= 180) hbarp = (h1p + h2p) / 2;
    else if (h1p + h2p < 360) hbarp = (h1p + h2p + 360) / 2;
    else hbarp = (h1p + h2p - 360) / 2;
  }

  const T =
    1 -
    0.17 * Math.cos(deg2rad(hbarp - 30)) +
    0.24 * Math.cos(deg2rad(2 * hbarp)) +
    0.32 * Math.cos(deg2rad(3 * hbarp + 6)) -
    0.20 * Math.cos(deg2rad(4 * hbarp - 63));

  const dTheta = 30 * Math.exp(-(((hbarp - 275) / 25) ** 2));
  const Cbarp7 = Cbarp ** 7;
  const RC = 2 * Math.sqrt(Cbarp7 / (Cbarp7 + pow25_7));

  const Lbarp50Sq = (Lbarp - 50) ** 2;
  const SL = 1 + (0.015 * Lbarp50Sq) / Math.sqrt(20 + Lbarp50Sq);
  const SC = 1 + 0.045 * Cbarp;
  const SH = 1 + 0.015 * Cbarp * T;
  const RT = -Math.sin(deg2rad(2 * dTheta)) * RC;

  const termL = dLp / SL;
  const termC = dCp / SC;
  const termH = dHp / SH;

  return Math.sqrt(termL * termL + termC * termC + termH * termH + RT * termC * termH);
}

/**
 * Normalize text into lowercase Unicode word tokens for verbatim n-gram matching.
 * @param {string | string[]} textOrSegments
 * @returns {string[]}
 */
function tokenizeWords(textOrSegments) {
  const joined = Array.isArray(textOrSegments)
    ? textOrSegments.filter((s) => typeof s === "string").join(" ")
    : typeof textOrSegments === "string"
      ? textOrSegments
      : "";
  const matches = joined.toLowerCase().match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu);
  return matches || [];
}

/**
 * Detect contiguous verbatim word overlap of length `>= minWords`.
 *
 * @param {string | string[]} referenceText
 * @param {string | string[]} targetText
 * @param {number} [minWords=8]
 * @returns {{ matched: boolean, consecutiveWordCount: number, matchedPhrase: string | null }}
 */
export function findConsecutiveWordOverlap(referenceText, targetText, minWords = 8) {
  const refTokens = tokenizeWords(referenceText);
  const tgtTokens = tokenizeWords(targetText);
  const threshold = Number.isInteger(minWords) && minWords >= 1 ? minWords : 8;

  if (refTokens.length < threshold || tgtTokens.length < threshold) {
    return { matched: false, consecutiveWordCount: 0, matchedPhrase: null };
  }

  const refNgrams = new Set();
  for (let i = 0; i <= refTokens.length - threshold; i += 1) {
    refNgrams.add(refTokens.slice(i, i + threshold).join("\u0001"));
  }

  for (let j = 0; j <= tgtTokens.length - threshold; j += 1) {
    const key = tgtTokens.slice(j, j + threshold).join("\u0001");
    if (refNgrams.has(key)) {
      // Extend forward to report full consecutive run length
      const phraseStart = tgtTokens.slice(j, j + threshold);
      let maxRun = threshold;
      const joinedRef = refTokens.join(" ");
      for (let k = j + threshold; k < tgtTokens.length; k += 1) {
        const candidate = [...phraseStart, tgtTokens[k]].join(" ");
        if (joinedRef.includes(candidate)) {
          phraseStart.push(tgtTokens[k]);
          maxRun += 1;
        } else {
          break;
        }
      }
      return {
        matched: true,
        consecutiveWordCount: maxRun,
        matchedPhrase: phraseStart.join(" "),
      };
    }
  }

  return { matched: false, consecutiveWordCount: 0, matchedPhrase: null };
}

/**
 * Compare a reference palette and a project palette using `Delta-E_OK` and `Delta-E_2000`.
 * Avoids false positives on single shared neutral tokens by checking all overlapping roles
 * (specifically requiring all overlapping roles to fall within thresholds).
 *
 * @param {Record<string, string> | string[]} referencePalette
 * @param {Record<string, string> | string[]} projectPalette
 * @param {{ deltaEOkThreshold?: number, deltaE2000Threshold?: number }} [thresholds]
 */
export function comparePalettes(referencePalette, projectPalette, thresholds = {}) {
  const policy = loadRuvPolicy();
  const okThreshold = thresholds.deltaEOkThreshold ?? policy.deltaEOkThreshold;
  const d2000Threshold = thresholds.deltaE2000Threshold ?? policy.deltaE2000Threshold;

  const pairs = [];
  if (Array.isArray(referencePalette) && Array.isArray(projectPalette)) {
    const count = Math.min(referencePalette.length, projectPalette.length);
    for (let i = 0; i < count; i += 1) {
      pairs.push({ role: `color-${i}`, refColor: referencePalette[i], targetColor: projectPalette[i] });
    }
  } else if (
    referencePalette &&
    projectPalette &&
    typeof referencePalette === "object" &&
    typeof projectPalette === "object"
  ) {
    const coreRoles = ["primary", "surface", "accent"];
    const refKeys = Object.keys(referencePalette);
    const overlapping = refKeys.filter((k) => typeof projectPalette[k] === "string" && typeof referencePalette[k] === "string");
    const coreOverlap = coreRoles.filter((k) => overlapping.includes(k));
    const keysToCompare = coreOverlap.length > 0 ? coreOverlap : overlapping;

    for (const key of keysToCompare) {
      pairs.push({ role: key, refColor: referencePalette[key], targetColor: projectPalette[key] });
    }
  }

  const comparisons = [];
  for (const pair of pairs) {
    try {
      const dOk = deltaEOk(pair.refColor, pair.targetColor);
      const d2000 = deltaE2000(pair.refColor, pair.targetColor);
      comparisons.push({
        role: pair.role,
        refColor: pair.refColor,
        targetColor: pair.targetColor,
        deltaEOk: Number(dOk.toFixed(6)),
        deltaE2000: Number(d2000.toFixed(4)),
        withinThreshold: dOk < okThreshold || d2000 < d2000Threshold,
      });
    } catch {
      // Skip unparseable token values cleanly without fabricating numbers
    }
  }

  const similar = comparisons.length > 0 && comparisons.every((c) => c.withinThreshold);
  return {
    comparedCount: comparisons.length,
    similar,
    comparisons,
    thresholds: { deltaEOkThreshold: okThreshold, deltaE2000Threshold: d2000Threshold },
  };
}

function parseUrlSafe(rawUrl) {
  if (typeof rawUrl !== "string" || rawUrl.trim().length === 0) return null;
  try {
    return new URL(rawUrl.trim());
  } catch {
    return null;
  }
}

function hostMatchesDomain(host, domain) {
  if (!host || !domain) return false;
  const h = host.toLowerCase();
  const d = domain.toLowerCase();
  return h === d || h.endsWith(`.${d}`);
}

function isExternalHotlinkUrl(rawUrl, options = {}) {
  const parsed = parseUrlSafe(rawUrl);
  if (!parsed) return false;
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;

  const host = parsed.hostname.toLowerCase();
  if (LOOPBACK_HOSTS.has(host)) return false;

  if (options.siteOrigin) {
    const siteParsed = parseUrlSafe(options.siteOrigin);
    if (siteParsed && siteParsed.origin === parsed.origin) return false;
  }

  if (options.allowRuntimeFontLink === true && ALLOWED_RUNTIME_FONT_HOSTS.has(host)) {
    return false;
  }

  return true;
}

function findBlockedPolicyForUrlOrSource({ url, sourceId }, policy, registry) {
  const parsed = parseUrlSafe(url);
  const host = parsed ? parsed.hostname.toLowerCase() : null;
  const normSourceId = typeof sourceId === "string" && sourceId.trim() ? sourceId.trim().toLowerCase() : null;

  const rules = Array.isArray(policy?.explicitSourcePolicies) ? policy.explicitSourcePolicies : [];
  for (const rule of rules) {
    if (rule.tier !== "BLOCKED") continue;
    const ruleIds = Array.isArray(rule.sourceIds) ? rule.sourceIds.map((s) => s.toLowerCase()) : [];
    const ruleDomains = Array.isArray(rule.domains) ? rule.domains.map((d) => d.toLowerCase()) : [];
    if (normSourceId && ruleIds.includes(normSourceId)) return rule;
    if (host && ruleDomains.some((d) => hostMatchesDomain(host, d))) return rule;
  }

  const sources = Array.isArray(registry?.sources) ? registry.sources : [];
  for (const src of sources) {
    const matchesId = normSourceId && typeof src.id === "string" && src.id.toLowerCase() === normSourceId;
    const allowedDomains = Array.isArray(src.allowedDomains) ? src.allowedDomains : [];
    const matchesHost = host && allowedDomains.some((d) => hostMatchesDomain(host, d));
    if ((matchesId || matchesHost) && src.capabilityStatus === "RESTRICTED") {
      return {
        id: src.id,
        tier: "BLOCKED",
        reason: src.license?.policyNote || `Source "${src.id}" is marked RESTRICTED in source-registry.json.`,
      };
    }
  }
  return null;
}

function resolveCanonicalClassification(ref, explicitMap, principleMap) {
  const explicit =
    ref.classification ||
    ref.ruvState ||
    explicitMap.get(ref.id) ||
    explicitMap.get(ref.url) ||
    null;

  if (typeof explicit === "string" && RUV_CLASSIFICATION_SET.has(explicit)) {
    return explicit;
  }

  const linkedPrinciple = ref.id ? principleMap.get(ref.id) : null;
  const hasAdaptationNotes =
    (typeof ref.adaptationNotes === "string" && ref.adaptationNotes.trim().length > 0) ||
    (Array.isArray(ref.adaptationNotes) && ref.adaptationNotes.length > 0) ||
    (linkedPrinciple && Array.isArray(linkedPrinciple.adaptationNotes) && linkedPrinciple.adaptationNotes.length > 0);

  if (ref.purpose === "DESIGN_PRINCIPLE" && hasAdaptationNotes) {
    return "PRINCIPLE_IMPLEMENTED";
  }
  if (hasAdaptationNotes || ref.status === "ADAPTATION_PLANNED") {
    return "MEANINGFULLY_ADAPTED";
  }
  if (ref.status === "SELECTED" || (typeof ref.selectionRationale === "string" && ref.selectionRationale.trim().length > 0)) {
    return "DECISION_INFLUENCED";
  }
  return "COLLECTED_ONLY";
}

function makeRuvIssue({
  index,
  ruleId,
  severity,
  status = "CONFIRMED",
  route,
  viewport,
  target = null,
  expected,
  observed,
  evidence = [],
  criticalRequirement = true,
  recommendedCorrection,
}) {
  return {
    id: `ruv-${String(index).padStart(3, "0")}`,
    ruleId,
    category: "ruv",
    severity,
    status,
    route,
    viewport,
    target,
    expected,
    observed,
    reproduction: [`Run RUV v3 Layer A verification on route ${route}`],
    evidence,
    sourceLocations: [],
    criticalRequirement,
    recommendedCorrection,
  };
}

/**
 * Evaluate Reference Utilization & Verification (RUV v3 Layer A).
 *
 * @param {{
 *   route?: string,
 *   viewport?: { width: number, height: number, deviceScaleFactor?: number } | null,
 *   siteOrigin?: string | null,
 *   direction?: Record<string, any> | null,
 *   visualManifest?: Record<string, any> | null,
 *   principleRecords?: Array<Record<string, any>>,
 *   observedUrls?: string[],
 *   cssUrls?: string[],
 *   domImages?: Array<{ src?: string, selector?: string }>,
 *   referencePalette?: Record<string, string> | string[] | null,
 *   projectPalette?: Record<string, string> | string[] | null,
 *   referenceCopy?: string | string[] | null,
 *   projectCopy?: string | string[] | null,
 *   referenceClassifications?: Array<{ id?: string, url?: string, classification: string }> | Record<string, string>,
 * }} [input]
 * @param {{
 *   policy?: Record<string, any>,
 *   registry?: Record<string, any>,
 *   deltaEOkThreshold?: number,
 *   deltaE2000Threshold?: number,
 *   consecutiveVerbatimWordsThreshold?: number,
 * }} [options]
 */
export function verifyReferenceUtilization(input = {}, options = {}) {
  const ruvPolicy = loadRuvPolicy();
  const licensePolicy = options.policy || loadLicensePolicy();
  const sourceRegistry = options.registry || loadSourceRegistry();

  const route = typeof input?.route === "string" && input.route.trim() ? input.route.trim() : "/";
  const viewport = sanitizeViewport(input?.viewport);
  const siteOrigin = typeof input?.siteOrigin === "string" ? input.siteOrigin : null;

  const issues = [];
  const signals = [];
  let issueIndex = 1;

  // 1. Validate principle-record.mjs entries when present
  const principleRecords = Array.isArray(input?.principleRecords) ? input.principleRecords : [];
  const principleMap = new Map();
  for (let i = 0; i < principleRecords.length; i += 1) {
    const rec = principleRecords[i];
    if (rec && typeof rec === "object" && rec.id) {
      principleMap.set(rec.id, rec);
    }
    const check = validatePrincipleRecord(rec);
    if (!check.valid) {
      issues.push(
        makeRuvIssue({
          index: issueIndex++,
          ruleId: "RUV_INVALID_PRINCIPLE_RECORD",
          severity: "CRITICAL",
          status: "CONFIRMED",
          route,
          viewport,
          target: { role: "reference", accessibleName: rec?.title || null, selector: rec?.id || `principle[${i}]`, tagName: null },
          expected: "All design principle records pass design-principle.schema.json and provenance honesty invariants",
          observed: `Invalid principle record (${rec?.id || i}): ${check.errors.map((e) => e.message).join("; ")}`,
          evidence: [{ errors: check.errors }],
          criticalRequirement: true,
          recommendedCorrection: "Fix missing provenanceSeparation, visualInspectionLimitation, or required fields in the principle record.",
        }),
      );
    }
  }

  // 2. Inspect visualManifest.assets[] via license-gate.mjs + provenance + hotlink checks
  const assets = Array.isArray(input?.visualManifest?.assets) ? input.visualManifest.assets : [];
  for (const asset of assets) {
    if (!asset || typeof asset !== "object") continue;
    const source = asset.source;
    const assetId = asset.id || "unknown-asset";

    // Provenance check
    const missingSourceObj = !source || typeof source !== "object" || typeof source.type !== "string";
    const externalMissingOrigin =
      source?.type === "external" &&
      !source.sourceId &&
      !source.sourceUrl &&
      !source.assetUrl;

    if (missingSourceObj || externalMissingOrigin) {
      issues.push(
        makeRuvIssue({
          index: issueIndex++,
          ruleId: "RUV_MISSING_PROVENANCE",
          severity: "CRITICAL",
          status: "CONFIRMED",
          route,
          viewport,
          target: { role: "asset", accessibleName: assetId, selector: asset.localPath || assetId, tagName: null },
          expected: "Every visual asset declares complete source provenance (source.type and sourceId/sourceUrl for external assets)",
          observed: `Asset "${assetId}" is missing verifiable source provenance`,
          evidence: [{ assetId, source: source || null }],
          criticalRequirement: true,
          recommendedCorrection: "Add source.type and verified sourceId/sourceUrl provenance to visual-manifest.json.",
        }),
      );
      continue;
    }

    // External hotlink check (allow runtime font links such as Fontshare / Google Fonts CSS2 when category === "font")
    const candidateHotlink = source.assetUrl || (asset.localPath ? null : source.sourceUrl);
    if (
      source.type === "external" &&
      !asset.localPath &&
      candidateHotlink &&
      isExternalHotlinkUrl(candidateHotlink, {
        siteOrigin,
        allowRuntimeFontLink: asset.category === "font",
      })
    ) {
      issues.push(
        makeRuvIssue({
          index: issueIndex++,
          ruleId: "RUV_EXTERNAL_HOTLINK",
          severity: "CRITICAL",
          status: "CONFIRMED",
          route,
          viewport,
          target: { role: "asset", accessibleName: assetId, selector: candidateHotlink, tagName: null },
          expected: "External visual assets are vendored locally rather than hotlinked at runtime",
          observed: `Prohibited external hotlink URL "${candidateHotlink}" for asset "${assetId}"`,
          evidence: [{ assetId, url: candidateHotlink }],
          criticalRequirement: true,
          recommendedCorrection: "Download and audit the asset locally under project assets and set localPath in visual-manifest.json.",
        }),
      );
    }

    // License & source-registry gate check
    const licenseResult = evaluateAssetLicense(asset, {
      intendedUsage: asset.license?.intendedUsage || (source.type === "bundled" ? "BUNDLE_IN_FORMFORGE" : "WEBSITE_ASSET"),
      policy: licensePolicy,
      registry: sourceRegistry,
    });
    if (!licenseResult.allowed) {
      const isMissingProvCode = licenseResult.code === "LICENSE_UNVERIFIED_BLOCKED";
      issues.push(
        makeRuvIssue({
          index: issueIndex++,
          ruleId: isMissingProvCode ? "RUV_MISSING_PROVENANCE" : "RUV_BLOCKED_LICENSE_SOURCE",
          severity: "CRITICAL",
          status: "CONFIRMED",
          route,
          viewport,
          target: { role: "asset", accessibleName: assetId, selector: source.sourceUrl || source.sourceId || assetId, tagName: null },
          expected: "All project assets pass license-gate.mjs and source-registry.json policy",
          observed: `Asset "${assetId}" rejected by license gate (${licenseResult.code}): ${licenseResult.reasons.join(" ")}`,
          evidence: [{ assetId, code: licenseResult.code, tier: licenseResult.tier, sourceId: source.sourceId || null }],
          criticalRequirement: true,
          recommendedCorrection: "Remove or replace the blocked/unverified asset with a verified permissive or user-owned asset.",
        }),
      );
    }
  }

  // 3. Inspect observed runtime/CSS URLs for prohibited external hotlinks & blocked domains
  const urlCandidates = [];
  for (const u of Array.isArray(input?.observedUrls) ? input.observedUrls : []) {
    if (typeof u === "string") urlCandidates.push({ url: u, selector: u, kind: "observedUrl" });
  }
  for (const u of Array.isArray(input?.cssUrls) ? input.cssUrls : []) {
    if (typeof u === "string") urlCandidates.push({ url: u, selector: u, kind: "cssUrl" });
  }
  for (const img of Array.isArray(input?.domImages) ? input.domImages : []) {
    if (img && typeof img.src === "string") {
      urlCandidates.push({ url: img.src, selector: img.selector || img.src, kind: "domImage" });
    }
  }

  const seenHotlinkUrls = new Set();
  for (const item of urlCandidates) {
    if (seenHotlinkUrls.has(item.url)) continue;
    const blockedRule = findBlockedPolicyForUrlOrSource({ url: item.url }, licensePolicy, sourceRegistry);
    if (blockedRule) {
      seenHotlinkUrls.add(item.url);
      issues.push(
        makeRuvIssue({
          index: issueIndex++,
          ruleId: "RUV_BLOCKED_LICENSE_SOURCE",
          severity: "CRITICAL",
          status: "CONFIRMED",
          route,
          viewport,
          target: { role: item.kind, accessibleName: null, selector: item.selector, tagName: item.kind === "domImage" ? "img" : null },
          expected: "Rendered assets must not reference blocked policy domains (e.g., undraw.co, hover.dev)",
          observed: `Blocked source URL detected (${item.url}): ${blockedRule.reason}`,
          evidence: [{ url: item.url, policyRuleId: blockedRule.id }],
          criticalRequirement: true,
          recommendedCorrection: "Replace blocked external domain assets with local permissive or original assets.",
        }),
      );
      continue;
    }

    if (isExternalHotlinkUrl(item.url, { siteOrigin, allowRuntimeFontLink: item.kind === "cssUrl" || item.kind === "observedUrl" })) {
      seenHotlinkUrls.add(item.url);
      issues.push(
        makeRuvIssue({
          index: issueIndex++,
          ruleId: "RUV_EXTERNAL_HOTLINK",
          severity: "CRITICAL",
          status: "CONFIRMED",
          route,
          viewport,
          target: { role: item.kind, accessibleName: null, selector: item.selector, tagName: item.kind === "domImage" ? "img" : null },
          expected: "Rendered media and CSS assets must be self-hosted rather than hotlinked from external domains",
          observed: `Prohibited external hotlink URL detected in ${item.kind}: ${item.url}`,
          evidence: [{ url: item.url, kind: item.kind }],
          criticalRequirement: true,
          recommendedCorrection: "Vendor the asset locally and reference the local path.",
        }),
      );
    }
  }

  // 4. Inspect direction.selectedReferences[] & classify into the 5 canonical states
  const explicitClassMap = new Map();
  if (Array.isArray(input?.referenceClassifications)) {
    for (const entry of input.referenceClassifications) {
      if (!entry || typeof entry !== "object") continue;
      if (entry.id) explicitClassMap.set(entry.id, entry.classification);
      if (entry.url) explicitClassMap.set(entry.url, entry.classification);
    }
  } else if (input?.referenceClassifications && typeof input.referenceClassifications === "object") {
    for (const [k, v] of Object.entries(input.referenceClassifications)) {
      explicitClassMap.set(k, v);
    }
  }

  const selectedReferences = Array.isArray(input?.direction?.selectedReferences)
    ? input.direction.selectedReferences
    : [];
  const classifications = [];

  for (let i = 0; i < selectedReferences.length; i += 1) {
    const ref = selectedReferences[i];
    if (!ref || typeof ref !== "object") continue;

    const refId = ref.id || `ref-${i + 1}`;
    const hasProvenance = Boolean(
      (typeof ref.id === "string" && ref.id.trim()) ||
      (typeof ref.url === "string" && ref.url.trim()) ||
      (typeof ref.sourceId === "string" && ref.sourceId.trim()) ||
      (typeof ref.title === "string" && ref.title.trim()),
    );
    const reusePurpose = ref.purpose === "CODE_REUSE" || ref.purpose === "ASSET_REUSE";

    if (!hasProvenance || (reusePurpose && !ref.url && !ref.sourceId && !principleMap.has(ref.id))) {
      issues.push(
        makeRuvIssue({
          index: issueIndex++,
          ruleId: "RUV_MISSING_PROVENANCE",
          severity: "CRITICAL",
          status: "CONFIRMED",
          route,
          viewport,
          target: { role: "reference", accessibleName: ref.title || refId, selector: refId, tagName: null },
          expected: "Selected references include traceable provenance (id/sourceId/url)",
          observed: `Reference "${refId}" lacks required provenance metadata`,
          evidence: [{ reference: ref }],
          criticalRequirement: true,
          recommendedCorrection: "Record canonical url, sourceId, and license metadata for the selected reference.",
        }),
      );
    }

    // Blocked source check for non-INSPIRATION reuse
    if (ref.purpose && ref.purpose !== "INSPIRATION" && ref.purpose !== "DESIGN_PRINCIPLE") {
      const blockedRule = findBlockedPolicyForUrlOrSource(
        { url: ref.url, sourceId: ref.sourceId || ref.id },
        licensePolicy,
        sourceRegistry,
      );
      if (blockedRule) {
        issues.push(
          makeRuvIssue({
            index: issueIndex++,
            ruleId: "RUV_BLOCKED_LICENSE_SOURCE",
            severity: "CRITICAL",
            status: "CONFIRMED",
            route,
            viewport,
            target: { role: "reference", accessibleName: ref.title || refId, selector: ref.url || refId, tagName: null },
            expected: "References from blocked policy sources may only be used for INSPIRATION, never CODE_REUSE or ASSET_REUSE",
            observed: `Reference "${refId}" targets blocked source for ${ref.purpose}: ${blockedRule.reason}`,
            evidence: [{ referenceId: refId, purpose: ref.purpose, policyRuleId: blockedRule.id }],
            criticalRequirement: true,
            recommendedCorrection: "Downgrade usage to INSPIRATION/DESIGN_PRINCIPLE or select a permissively licensed source.",
          }),
        );
      }
    }

    const classification = resolveCanonicalClassification(ref, explicitClassMap, principleMap);
    classifications.push({
      id: refId,
      title: ref.title || null,
      url: ref.url || null,
      purpose: ref.purpose || null,
      classification,
    });

    if (classification === "MECHANICALLY_COPIED") {
      issues.push(
        makeRuvIssue({
          index: issueIndex++,
          ruleId: "RUV_MECHANICALLY_COPIED",
          severity: "CRITICAL",
          status: "CONFIRMED",
          route,
          viewport,
          target: { role: "reference", accessibleName: ref.title || refId, selector: ref.url || refId, tagName: null },
          expected: "References must be adapted or principle-implemented rather than mechanically copied",
          observed: `Reference "${refId}" classified as MECHANICALLY_COPIED`,
          evidence: [{ referenceId: refId, classification }],
          criticalRequirement: true,
          recommendedCorrection: "Re-implement structural principles using the project's Brand Spine instead of copying the reference.",
        }),
      );
    }

    // Per-reference similarity signals (non-blocking REVIEW_SIGNAL)
    if (ref.referencePalette && input?.projectPalette) {
      const paletteCmp = comparePalettes(ref.referencePalette, input.projectPalette, options);
      if (paletteCmp.similar) {
        const signal = {
          code: ruvPolicy.signalCode,
          kind: "palette-similarity",
          status: "REVIEW_SIGNAL",
          requiresMultimodalReview: true,
          referenceId: refId,
          comparisons: paletteCmp.comparisons,
          thresholds: paletteCmp.thresholds,
        };
        signals.push(signal);
        issues.push(
          makeRuvIssue({
            index: issueIndex++,
            ruleId: ruvPolicy.signalCode,
            severity: "MINOR",
            status: "REVIEW_SIGNAL",
            route,
            viewport,
            target: { role: "reference", accessibleName: ref.title || refId, selector: refId, tagName: null, requiresMultimodalReview: true },
            expected: "Palette similarity signals undergo contextual multimodal review rather than automatic failure",
            observed: `Palette closely matches reference "${refId}" within Delta-E_OK < ${paletteCmp.thresholds.deltaEOkThreshold} or Delta-E_2000 < ${paletteCmp.thresholds.deltaE2000Threshold}`,
            evidence: [signal],
            criticalRequirement: false,
            recommendedCorrection: "Perform multimodal critic review to verify palette alignment reflects intentional brand identity rather than mechanical copying.",
          }),
        );
      }
    }

    if (ref.referenceCopy && input?.projectCopy) {
      const minWords = options.consecutiveVerbatimWordsThreshold ?? ruvPolicy.consecutiveVerbatimWordsThreshold;
      const overlap = findConsecutiveWordOverlap(ref.referenceCopy, input.projectCopy, minWords);
      if (overlap.matched) {
        const signal = {
          code: ruvPolicy.signalCode,
          kind: "verbatim-copy-overlap",
          status: "REVIEW_SIGNAL",
          requiresMultimodalReview: true,
          referenceId: refId,
          consecutiveWordCount: overlap.consecutiveWordCount,
          matchedPhrase: overlap.matchedPhrase,
          threshold: minWords,
        };
        signals.push(signal);
        issues.push(
          makeRuvIssue({
            index: issueIndex++,
            ruleId: ruvPolicy.signalCode,
            severity: "MINOR",
            status: "REVIEW_SIGNAL",
            route,
            viewport,
            target: { role: "reference", accessibleName: ref.title || refId, selector: refId, tagName: null, requiresMultimodalReview: true },
            expected: "Verbatim copy overlap signals undergo contextual multimodal review rather than automatic failure",
            observed: `Detected ${overlap.consecutiveWordCount} consecutive matching words (>= ${minWords}) with reference "${refId}"`,
            evidence: [signal],
            criticalRequirement: false,
            recommendedCorrection: "Review matched copy in context to confirm whether it is standard domain terminology or needs original rewriting.",
          }),
        );
      }
    }
  }

  // Also allow standalone classification entries (when caller passes confirmed Layer B classifications directly)
  if (selectedReferences.length === 0 && explicitClassMap.size > 0) {
    for (const [refKey, cls] of explicitClassMap.entries()) {
      if (!RUV_CLASSIFICATION_SET.has(cls)) continue;
      classifications.push({ id: refKey, title: null, url: null, purpose: null, classification: cls });
      if (cls === "MECHANICALLY_COPIED") {
        issues.push(
          makeRuvIssue({
            index: issueIndex++,
            ruleId: "RUV_MECHANICALLY_COPIED",
            severity: "CRITICAL",
            status: "CONFIRMED",
            route,
            viewport,
            target: { role: "reference", accessibleName: refKey, selector: refKey, tagName: null },
            expected: "References must not be mechanically copied",
            observed: `Reference "${refKey}" classified as MECHANICALLY_COPIED`,
            evidence: [{ referenceId: refKey, classification: cls }],
            criticalRequirement: true,
            recommendedCorrection: "Replace copied implementation with original Brand-Spine adaptation.",
          }),
        );
      }
    }
  }

  // 5. Top-level calibrated similarity signals (when referencePalette / referenceCopy provided at top level)
  if (input?.referencePalette && input?.projectPalette) {
    const paletteCmp = comparePalettes(input.referencePalette, input.projectPalette, options);
    if (paletteCmp.similar) {
      const signal = {
        code: ruvPolicy.signalCode,
        kind: "palette-similarity",
        status: "REVIEW_SIGNAL",
        requiresMultimodalReview: true,
        referenceId: null,
        comparisons: paletteCmp.comparisons,
        thresholds: paletteCmp.thresholds,
      };
      signals.push(signal);
      issues.push(
        makeRuvIssue({
          index: issueIndex++,
          ruleId: ruvPolicy.signalCode,
          severity: "MINOR",
          status: "REVIEW_SIGNAL",
          route,
          viewport,
          target: { role: "palette", accessibleName: "projectPalette", selector: ":root", tagName: null, requiresMultimodalReview: true },
          expected: "Palette similarity signals undergo contextual multimodal review rather than automatic failure",
          observed: `Project palette closely matches referencePalette (Delta-E_OK < ${paletteCmp.thresholds.deltaEOkThreshold} or Delta-E_2000 < ${paletteCmp.thresholds.deltaE2000Threshold})`,
          evidence: [signal],
          criticalRequirement: false,
          recommendedCorrection: "Verify palette choices via multimodal review; never fail automatically on similarity thresholds alone.",
        }),
      );
    }
  }

  if (input?.referenceCopy && input?.projectCopy) {
    const minWords = options.consecutiveVerbatimWordsThreshold ?? ruvPolicy.consecutiveVerbatimWordsThreshold;
    const overlap = findConsecutiveWordOverlap(input.referenceCopy, input.projectCopy, minWords);
    if (overlap.matched) {
      const signal = {
        code: ruvPolicy.signalCode,
        kind: "verbatim-copy-overlap",
        status: "REVIEW_SIGNAL",
        requiresMultimodalReview: true,
        referenceId: null,
        consecutiveWordCount: overlap.consecutiveWordCount,
        matchedPhrase: overlap.matchedPhrase,
        threshold: minWords,
      };
      signals.push(signal);
      issues.push(
        makeRuvIssue({
          index: issueIndex++,
          ruleId: ruvPolicy.signalCode,
          severity: "MINOR",
          status: "REVIEW_SIGNAL",
          route,
          viewport,
          target: { role: "copy", accessibleName: "projectCopy", selector: "body", tagName: "body", requiresMultimodalReview: true },
          expected: "Verbatim copy overlap signals undergo contextual multimodal review rather than automatic failure",
          observed: `Detected ${overlap.consecutiveWordCount} consecutive matching words (>= ${minWords}) between referenceCopy and projectCopy`,
          evidence: [signal],
          criticalRequirement: false,
          recommendedCorrection: "Review matched wording with multimodal critic to distinguish standard micro-copy from copied prose.",
        }),
      );
    }
  }

  const hardFailCount = issues.filter((i) => i.status === "CONFIRMED").length;
  const reviewSignalCount = signals.length;

  return {
    ok: hardFailCount === 0,
    classifications,
    signals,
    issues,
    hardFailCount,
    reviewSignalCount,
    requiresMultimodalReview: reviewSignalCount > 0,
    summary: {
      route,
      referenceCount: selectedReferences.length,
      assetCount: assets.length,
      principleRecordCount: principleRecords.length,
      hardFailCount,
      reviewSignalCount,
    },
  };
}
