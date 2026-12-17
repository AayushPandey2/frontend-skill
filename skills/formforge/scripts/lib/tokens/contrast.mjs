/**
 * Normative WCAG 2.x and Advisory APCA (W3 0.0.98G-4g) contrast evaluation
 * for Formforge v6.0.0-alpha.3.
 *
 * - WCAG 2.x is normative and evaluated at full floating-point precision
 *   (never rounding a failing ratio such as 4.496 into a passing 4.5).
 * - APCA W3 0.0.98G-4g (Myndex / SAPC-APCA) is strictly advisory and
 *   non-normative, preserving signed Lc and polarity.
 *
 * Zero third-party runtime dependencies; Node.js >=18.18.0 ESM only.
 */
import { badArgs } from "../core/errors.mjs";
import { formatHex, parseColor, srgbToLinear } from "./oklch.mjs";

export const APCA_VERSION = "0.0.98G-4g";

const APCA_ATTRIBUTION =
  "APCA-W3 0.0.98G-4g (SAPC-APCA by Andrew Somers / Myndex Research) — advisory perceptual contrast model, non-normative.";

const APCA_FONT_LIMITATIONS =
  "APCA Lc values depend on font weight, font size, x-height, stroke width, and rendering context. Token-level Lc scores are advisory only and do not substitute for WCAG 2.x conformance or font-specific legibility verification.";

const WCAG_SCOPE_DISCLAIMER =
  "Static token-level contrast verification evaluates declared foreground/background color pairs against WCAG 2.x relative luminance thresholds. Rendered pages with background images, gradients, overlays, or dynamic states require runtime visual verification.";

// Exact APCA W3 0.0.98G-4g constants
const APCA_SRCO = 0.2126729;
const APCA_SGCO = 0.7151522;
const APCA_SBCO = 0.0721750;
const APCA_MAIN_TRC = 2.4;
const APCA_BLK_THRS = 0.022;
const APCA_BLK_CLMP = 1.414;
const APCA_NORM_BG = 0.56;
const APCA_NORM_TXT = 0.57;
const APCA_REV_TXT = 0.62;
const APCA_REV_BG = 0.65;
const APCA_SCALE_BOW = 1.14;
const APCA_SCALE_WOB = 1.14;
const APCA_LO_BOW_OFFSET = 0.027;
const APCA_LO_WOB_OFFSET = 0.027;
const APCA_LO_CLIP = 0.1;
const APCA_DELTA_Y_MIN = 0.0005;

const WCAG_THRESHOLDS = Object.freeze({
  "normal-text": Object.freeze({ AA: 4.5, AAA: 7.0 }),
  "large-text": Object.freeze({ AA: 3.0, AAA: 4.5 }),
  "ui-component": Object.freeze({ AA: 3.0, AAA: 3.0 }),
});

const EXEMPT_ROLES = new Set(["decorative", "disabled"]);

const UNRESOLVED_BG_PATTERN = /^(?:linear-gradient|radial-gradient|conic-gradient|repeating-linear-gradient|repeating-radial-gradient|url|image-set)\s*\(/i;
const UNRESOLVED_KEYWORDS = new Set(["unknown", "transparent", "gradient", "image", "inherit", "currentcolor"]);

/**
 * Clamp a number to [0, 1].
 * @param {number} v
 * @returns {number}
 */
function clamp01(v) {
  if (v <= 0) return 0;
  if (v >= 1) return 1;
  return v;
}

/**
 * Resolve a color input (CSS string or `{ r, g, b, alpha? }` object) into normalized sRGB [0, 1].
 * @param {string | { r: number, g: number, b: number, alpha?: number }} color
 * @returns {{ r: number, g: number, b: number, alpha: number, hex: string }}
 */
function resolveColorToRgba(color) {
  if (typeof color === "string") {
    const parsed = parseColor(color);
    return {
      r: parsed.rgb.r,
      g: parsed.rgb.g,
      b: parsed.rgb.b,
      alpha: parsed.alpha,
      hex: parsed.hex,
    };
  }
  if (color && typeof color === "object") {
    const { r, g, b } = color;
    const alpha = color.alpha === undefined ? 1 : color.alpha;
    if (
      typeof r !== "number" || !Number.isFinite(r) || r < 0 || r > 1 ||
      typeof g !== "number" || !Number.isFinite(g) || g < 0 || g > 1 ||
      typeof b !== "number" || !Number.isFinite(b) || b < 0 || b > 1 ||
      typeof alpha !== "number" || !Number.isFinite(alpha) || alpha < 0 || alpha > 1
    ) {
      throw badArgs("RGB color channels must be finite numbers in [0, 1]", { received: color });
    }
    return { r, g, b, alpha, hex: formatHex({ r, g, b, alpha }) };
  }
  throw badArgs("Expected color string or { r, g, b, alpha? } object", { received: color });
}

/**
 * Detect whether a color value represents an unknown, translucent, gradient, or image surface.
 * @param {unknown} value
 * @returns {{ unresolved: boolean, reason: string | null }}
 */
function detectUnresolvedColor(value) {
  if (value === null || value === undefined || value === "") {
    return { unresolved: true, reason: "missing-color" };
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (UNRESOLVED_KEYWORDS.has(trimmed.toLowerCase())) {
      return { unresolved: true, reason: `unresolved-${trimmed.toLowerCase()}` };
    }
    if (UNRESOLVED_BG_PATTERN.test(trimmed)) {
      return { unresolved: true, reason: "dynamic-gradient-or-image-surface" };
    }
    return { unresolved: false, reason: null };
  }
  if (typeof value === "object") {
    const kind = typeof value.kind === "string" ? value.kind.toLowerCase() : null;
    if (kind === "gradient" || kind === "image" || kind === "unknown" || kind === "translucent") {
      return { unresolved: true, reason: `unresolved-${kind}` };
    }
  }
  return { unresolved: false, reason: null };
}

/**
 * Compute WCAG 2.x relative luminance of an sRGB color.
 * Y = 0.2126 * R_lin + 0.7152 * G_lin + 0.0722 * B_lin
 *
 * @param {string | { r: number, g: number, b: number }} color
 * @returns {number}
 */
export function relativeLuminance(color) {
  const rgba = resolveColorToRgba(color);
  const rLin = srgbToLinear(rgba.r);
  const gLin = srgbToLinear(rgba.g);
  const bLin = srgbToLinear(rgba.b);
  return 0.2126 * rLin + 0.7152 * gLin + 0.0722 * bLin;
}

/**
 * Porter-Duff source-over alpha compositing of `fg` over `bg` in sRGB.
 *
 * @param {string | { r: number, g: number, b: number, alpha?: number }} fg
 * @param {string | { r: number, g: number, b: number, alpha?: number }} bg
 * @returns {{ r: number, g: number, b: number, alpha: number, hex: string }}
 */
export function compositeOver(fg, bg) {
  const f = resolveColorToRgba(fg);
  const b = resolveColorToRgba(bg);

  const fa = clamp01(f.alpha);
  const ba = clamp01(b.alpha);
  const outAlpha = fa + ba * (1 - fa);

  if (outAlpha <= 0) {
    return { r: 0, g: 0, b: 0, alpha: 0, hex: "#00000000" };
  }

  const r = clamp01((f.r * fa + b.r * ba * (1 - fa)) / outAlpha);
  const g = clamp01((f.g * fa + b.g * ba * (1 - fa)) / outAlpha);
  const bl = clamp01((f.b * fa + b.b * ba * (1 - fa)) / outAlpha);

  return {
    r,
    g,
    b: bl,
    alpha: outAlpha,
    hex: formatHex({ r, g, b: bl, alpha: outAlpha }),
  };
}

/**
 * Compute exact WCAG 2.x contrast ratio `(L1 + 0.05) / (L2 + 0.05)` with full
 * floating-point precision (never rounded). Composites translucent `fg` over opaque `bg`.
 *
 * @param {string | { r: number, g: number, b: number, alpha?: number }} fg
 * @param {string | { r: number, g: number, b: number, alpha?: number }} bg
 * @returns {number}
 */
export function wcagContrastRatio(fg, bg) {
  const f = resolveColorToRgba(fg);
  const b = resolveColorToRgba(bg);

  const effectiveFg = f.alpha < 1 ? compositeOver(f, b) : f;
  const lumFg = relativeLuminance(effectiveFg);
  const lumBg = relativeLuminance(b);

  const l1 = Math.max(lumFg, lumBg);
  const l2 = Math.min(lumFg, lumBg);
  return (l1 + 0.05) / (l2 + 0.05);
}

/**
 * Evaluate a single foreground/background pair against normative WCAG 2.x thresholds.
 *
 * @param {{
 *   id: string,
 *   fg: string | { r: number, g: number, b: number, alpha?: number } | null,
 *   bg: string | { r: number, g: number, b: number, alpha?: number } | null,
 *   role?: 'normal-text' | 'large-text' | 'ui-component' | 'decorative' | 'disabled',
 *   targetLevel?: 'AA' | 'AAA',
 * }} pair
 */
export function evaluateWcagPair(pair) {
  if (!pair || typeof pair !== "object") {
    throw badArgs("evaluateWcagPair requires a pair object", { received: pair });
  }
  const id = typeof pair.id === "string" && pair.id.trim().length > 0 ? pair.id : "unnamed-pair";
  const role = pair.role ?? "normal-text";
  const targetLevel = pair.targetLevel ?? "AA";

  if (targetLevel !== "AA" && targetLevel !== "AAA") {
    throw badArgs(`Invalid WCAG targetLevel: "${targetLevel}" (expected "AA" or "AAA")`, {
      field: "targetLevel",
      received: targetLevel,
    });
  }

  if (EXEMPT_ROLES.has(role)) {
    return {
      id,
      role,
      targetLevel,
      threshold: null,
      fg: typeof pair.fg === "string" ? pair.fg : null,
      bg: typeof pair.bg === "string" ? pair.bg : null,
      ratio: null,
      pass: null,
      status: "NOT_EVALUATED",
      reason: `exempt-role:${role}`,
    };
  }

  if (!Object.prototype.hasOwnProperty.call(WCAG_THRESHOLDS, role)) {
    throw badArgs(`Invalid WCAG contrast role: "${role}"`, {
      field: "role",
      received: role,
      expected: [...Object.keys(WCAG_THRESHOLDS), ...EXEMPT_ROLES],
    });
  }

  const threshold = WCAG_THRESHOLDS[role][targetLevel];

  const bgCheck = detectUnresolvedColor(pair.bg);
  if (bgCheck.unresolved) {
    return {
      id,
      role,
      targetLevel,
      threshold,
      fg: typeof pair.fg === "string" ? pair.fg : null,
      bg: typeof pair.bg === "string" ? pair.bg : null,
      ratio: null,
      pass: null,
      status: "UNRESOLVED",
      reason: bgCheck.reason,
    };
  }

  const fgCheck = detectUnresolvedColor(pair.fg);
  if (fgCheck.unresolved) {
    return {
      id,
      role,
      targetLevel,
      threshold,
      fg: typeof pair.fg === "string" ? pair.fg : null,
      bg: typeof pair.bg === "string" ? pair.bg : null,
      ratio: null,
      pass: null,
      status: "UNRESOLVED",
      reason: fgCheck.reason,
    };
  }

  const parsedBg = resolveColorToRgba(pair.bg);
  if (parsedBg.alpha < 1 - 1e-9) {
    return {
      id,
      role,
      targetLevel,
      threshold,
      fg: typeof pair.fg === "string" ? pair.fg : null,
      bg: parsedBg.hex,
      ratio: null,
      pass: null,
      status: "UNRESOLVED",
      reason: "translucent-background-without-opaque-backdrop",
    };
  }

  const parsedFg = resolveColorToRgba(pair.fg);
  const compositedFg = parsedFg.alpha < 1 - 1e-9 ? compositeOver(parsedFg, parsedBg) : parsedFg;
  const ratio = wcagContrastRatio(compositedFg, parsedBg);
  // Strict unrounded comparison: 4.496 < 4.5 fails.
  const pass = ratio >= threshold;

  return {
    id,
    role,
    targetLevel,
    threshold,
    fg: parsedFg.hex,
    bg: parsedBg.hex,
    compositedFg: parsedFg.alpha < 1 - 1e-9 ? compositedFg.hex : undefined,
    ratio,
    pass,
    status: pass ? "PASS" : "FAIL",
  };
}

/**
 * Evaluate a list of color pairs and return the canonical TC-06 normative WCAG 2.x report.
 *
 * @param {Array<{ id: string, fg: unknown, bg: unknown, role?: string, targetLevel?: 'AA' | 'AAA' }>} pairs
 * @param {{ targetLevel?: 'AA' | 'AAA' }} [opts]
 */
export function evaluateWcagReport(pairs, opts = {}) {
  if (!Array.isArray(pairs)) {
    throw badArgs("evaluateWcagReport requires an array of pairs", { received: typeof pairs });
  }
  const targetLevel = opts?.targetLevel ?? "AA";
  if (targetLevel !== "AA" && targetLevel !== "AAA") {
    throw badArgs(`Invalid WCAG targetLevel: "${targetLevel}"`, { received: targetLevel });
  }

  const evaluatedPairs = [];
  const failedPairs = [];
  const notEvaluatedPairs = [];

  for (const pair of pairs) {
    const result = evaluateWcagPair({
      ...pair,
      targetLevel: pair?.targetLevel ?? targetLevel,
    });
    if (result.status === "PASS") {
      evaluatedPairs.push(result);
    } else if (result.status === "FAIL") {
      evaluatedPairs.push(result);
      failedPairs.push(result);
    } else {
      notEvaluatedPairs.push(result);
    }
  }

  return {
    wcagNormative: {
      normative: true,
      standard: "WCAG 2.x",
      targetLevel,
      evaluatedPairs,
      failedPairs,
      notEvaluatedPairs,
      scopeDisclaimer: WCAG_SCOPE_DISCLAIMER,
    },
  };
}

/**
 * Compute APCA W3 0.0.98G-4g signed Lightness Contrast (Lc) and polarity.
 * - Positive Lc (`dark-on-light` / BoW): dark text on light background.
 * - Negative Lc (`light-on-dark` / WoB): light text on dark background.
 * - Zero Lc (`none`): sub-threshold luminance difference.
 *
 * @param {string | { r: number, g: number, b: number, alpha?: number }} fg
 * @param {string | { r: number, g: number, b: number, alpha?: number }} bg
 * @returns {{ lc: number, absLc: number, polarity: 'dark-on-light' | 'light-on-dark' | 'none', version: string }}
 */
export function apcaContrast(fg, bg) {
  const f = resolveColorToRgba(fg);
  const b = resolveColorToRgba(bg);
  const effectiveFg = f.alpha < 1 - 1e-9 ? compositeOver(f, b) : f;

  // Step 1: Luminance Y using APCA 0.0.98G-4g power curve (mainTRC = 2.4)
  let yTxt =
    APCA_SRCO * Math.pow(effectiveFg.r, APCA_MAIN_TRC) +
    APCA_SGCO * Math.pow(effectiveFg.g, APCA_MAIN_TRC) +
    APCA_SBCO * Math.pow(effectiveFg.b, APCA_MAIN_TRC);
  let yBg =
    APCA_SRCO * Math.pow(b.r, APCA_MAIN_TRC) +
    APCA_SGCO * Math.pow(b.g, APCA_MAIN_TRC) +
    APCA_SBCO * Math.pow(b.b, APCA_MAIN_TRC);

  // Step 2: Soft clamp near-black luminance
  yTxt = yTxt > APCA_BLK_THRS ? yTxt : yTxt + Math.pow(APCA_BLK_THRS - yTxt, APCA_BLK_CLMP);
  yBg = yBg > APCA_BLK_THRS ? yBg : yBg + Math.pow(APCA_BLK_THRS - yBg, APCA_BLK_CLMP);

  // Step 3: Minimum luminance delta check
  if (Math.abs(yBg - yTxt) < APCA_DELTA_Y_MIN) {
    return { lc: 0, absLc: 0, polarity: "none", version: APCA_VERSION };
  }

  // Step 4: Polarity-specific SAPC calculation & low-contrast clip/offset
  let outputContrast = 0;
  /** @type {'dark-on-light' | 'light-on-dark' | 'none'} */
  let polarity = "none";

  if (yBg > yTxt) {
    const sapc = (Math.pow(yBg, APCA_NORM_BG) - Math.pow(yTxt, APCA_NORM_TXT)) * APCA_SCALE_BOW;
    outputContrast = sapc < APCA_LO_CLIP ? 0 : sapc - APCA_LO_BOW_OFFSET;
    polarity = outputContrast === 0 ? "none" : "dark-on-light";
  } else {
    const sapc = (Math.pow(yBg, APCA_REV_BG) - Math.pow(yTxt, APCA_REV_TXT)) * APCA_SCALE_WOB;
    outputContrast = sapc > -APCA_LO_CLIP ? 0 : sapc + APCA_LO_WOB_OFFSET;
    polarity = outputContrast === 0 ? "none" : "light-on-dark";
  }

  const lc = outputContrast * 100;
  return {
    lc: Object.is(lc, -0) ? 0 : lc,
    absLc: Math.abs(lc),
    polarity,
    version: APCA_VERSION,
  };
}

/**
 * Evaluate a list of color pairs with advisory APCA W3 0.0.98G-4g.
 *
 * @param {Array<{ id: string, fg: unknown, bg: unknown, role?: string }>} pairs
 */
export function evaluateApcaReport(pairs) {
  if (!Array.isArray(pairs)) {
    throw badArgs("evaluateApcaReport requires an array of pairs", { received: typeof pairs });
  }

  const evaluatedPairs = pairs.map((pair) => {
    const id = typeof pair?.id === "string" && pair.id.trim().length > 0 ? pair.id : "unnamed-pair";
    const role = pair?.role ?? "normal-text";

    const bgCheck = detectUnresolvedColor(pair?.bg);
    const fgCheck = detectUnresolvedColor(pair?.fg);
    if (bgCheck.unresolved || fgCheck.unresolved) {
      return {
        id,
        role,
        fg: typeof pair?.fg === "string" ? pair.fg : null,
        bg: typeof pair?.bg === "string" ? pair.bg : null,
        lc: null,
        absLc: null,
        polarity: "none",
        status: "UNRESOLVED",
        reason: bgCheck.unresolved ? bgCheck.reason : fgCheck.reason,
      };
    }

    const parsedBg = resolveColorToRgba(pair.bg);
    if (parsedBg.alpha < 1 - 1e-9) {
      return {
        id,
        role,
        fg: typeof pair?.fg === "string" ? pair.fg : null,
        bg: parsedBg.hex,
        lc: null,
        absLc: null,
        polarity: "none",
        status: "UNRESOLVED",
        reason: "translucent-background-without-opaque-backdrop",
      };
    }

    const parsedFg = resolveColorToRgba(pair.fg);
    const result = apcaContrast(parsedFg, parsedBg);
    return {
      id,
      role,
      fg: parsedFg.hex,
      bg: parsedBg.hex,
      lc: result.lc,
      absLc: result.absLc,
      polarity: result.polarity,
      status: "EVALUATED",
    };
  });

  return {
    apcaAdvisory: {
      normative: false,
      advisoryOnly: true,
      implementationVersion: APCA_VERSION,
      attribution: APCA_ATTRIBUTION,
      fontLimitations: APCA_FONT_LIMITATIONS,
      evaluatedPairs,
    },
  };
}
